import io
import math
from typing import List, Optional
import cv2
import numpy as np
from PIL import Image
from fastapi import FastAPI, File, UploadFile, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

app = FastAPI(
    title="WeaveStudio Pro - Fabric Scanner & Image Analysis API",
    description="Microservice for fabric image analysis, color extraction, and weave point detection",
    version="1.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

def rgb_to_hex(r: int, g: int, b: int) -> str:
    return f"#{int(r):02x}{int(g):02x}{int(b):02x}"

def extract_palette_kmeans(img_rgb: np.ndarray, k: int = 5) -> List[str]:
    """Extract dominant colors using OpenCV's fast K-Means."""
    pixels = img_rgb.reshape((-1, 3)).astype(np.float32)
    if len(pixels) == 0:
        return ["#1e293b", "#3b82f6", "#ef4444", "#ffffff"]
    
    # Subsample if large for speed
    if len(pixels) > 50000:
        indices = np.random.choice(len(pixels), 50000, replace=False)
        pixels = pixels[indices]

    criteria = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 10, 1.0)
    flags = cv2.KMEANS_PP_CENTERS
    k = min(k, len(pixels))
    _, labels, centers = cv2.kmeans(pixels, k, None, criteria, 10, flags)
    
    # Sort by frequency
    counts = np.bincount(labels.flatten())
    sorted_idx = np.argsort(-counts)
    
    hex_colors = []
    for idx in sorted_idx:
        r, g, b = np.clip(centers[idx], 0, 255)
        hex_colors.append(rgb_to_hex(r, g, b))
    return hex_colors

@app.get("/api/health")
def health_check():
    return {"status": "ok", "service": "WeaveStudio Pro Scanner API"}

@app.post("/api/scan-fabric")
async def scan_fabric(
    file: UploadFile = File(...),
    grid_w: int = Form(16),
    grid_h: int = Form(16),
    num_colors: int = Form(4)
):
    """
    Analyzes fabric photo:
    1. Extracts dominant colors via K-Means
    2. Segments into grid_w x grid_h interlacing cells
    3. Evaluates horizontal vs vertical gradient dominance (Sobel) to classify 1 (warp over weft) vs 0 (weft over warp)
    """
    try:
        contents = await file.read()
        pil_image = Image.open(io.BytesIO(contents)).convert("RGB")
        img_np = np.array(pil_image)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Invalid image file: {str(e)}")

    h_img, w_img, _ = img_np.shape
    palette = extract_palette_kmeans(img_np, k=max(2, min(num_colors, 8)))

    # Convert to grayscale & compute gradients
    gray = cv2.cvtColor(img_np, cv2.COLOR_RGB2GRAY)
    
    # Contrast enhancement (CLAHE)
    clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
    enhanced = clahe.apply(gray)
    
    # Sobel gradients
    sobel_x = cv2.Sobel(enhanced, cv2.CV_32F, 1, 0, ksize=3) # Vertical edges (horizontal yarn features)
    sobel_y = cv2.Sobel(enhanced, cv2.CV_32F, 0, 1, ksize=3) # Horizontal edges (vertical yarn features)
    
    cell_w = w_img / grid_w
    cell_h = h_img / grid_h
    
    draft = []
    warp_colors = []
    weft_colors = []
    
    # Determine dominant warp & weft colors from image edges/palette
    primary_warp = palette[0] if len(palette) > 0 else "#2563eb"
    primary_weft = palette[1] if len(palette) > 1 else "#f8fafc"

    # Analyze cell by cell
    for r in range(grid_h):
        row = []
        y_start = int(r * cell_h)
        y_end = int((r + 1) * cell_h)
        
        for c in range(grid_w):
            x_start = int(c * cell_w)
            x_end = int((c + 1) * cell_w)
            
            # Sub-patch
            patch_sx = np.abs(sobel_x[y_start:y_end, x_start:x_end])
            patch_sy = np.abs(sobel_y[y_start:y_end, x_start:x_end])
            patch_gray = enhanced[y_start:y_end, x_start:x_end]
            
            # Vertical gradient dominance vs horizontal gradient dominance
            # Warp yarns run vertically (high vertical coherence / horizontal gradient variation)
            # Weft yarns run horizontally
            v_score = np.mean(patch_sx) if patch_sx.size > 0 else 0.5
            h_score = np.mean(patch_sy) if patch_sy.size > 0 else 0.5
            center_val = np.mean(patch_gray) if patch_gray.size > 0 else 128
            
            # Combined heuristic
            is_warp_up = 1 if (v_score >= h_score * 0.95 and center_val > 100) or (v_score > h_score * 1.05) else 0
            row.append(is_warp_up)
            
        draft.append(row)
        weft_colors.append(primary_weft)

    for c in range(grid_w):
        warp_colors.append(primary_warp)

    return {
        "status": "success",
        "grid_w": grid_w,
        "grid_h": grid_h,
        "draft": draft,
        "palette": palette,
        "warp_colors": warp_colors,
        "weft_colors": weft_colors
    }

@app.post("/api/quantize-artwork")
async def quantize_artwork(
    file: UploadFile = File(...),
    num_colors: int = Form(4),
    target_width: int = Form(64),
    target_height: int = Form(64)
):
    """
    Quantizes artwork for Jacquard / Dobby weave generation:
    1. Resizes image to target draft dimensions
    2. Quantizes to N palette colors using K-Means
    3. Returns color index matrix and palette hex list
    """
    try:
        contents = await file.read()
        pil_image = Image.open(io.BytesIO(contents)).convert("RGB")
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Invalid image file: {str(e)}")

    # Resize to target weave draft size
    resized = pil_image.resize((target_width, target_height), Image.Resampling.LANCZOS)
    img_np = np.array(resized)
    
    palette = extract_palette_kmeans(img_np, k=num_colors)
    
    # Quantize each pixel to closest palette color
    # Convert palette to RGB array
    palette_rgb = np.array([
        [int(hex_c[1:3], 16), int(hex_c[3:5], 16), int(hex_c[5:7], 16)]
        for hex_c in palette
    ], dtype=np.float32)
    
    flat_pixels = img_np.reshape((-1, 3)).astype(np.float32)
    # Distances to all palette colors: shape (pixels, num_colors)
    dists = np.linalg.norm(flat_pixels[:, None, :] - palette_rgb[None, :, :], axis=2)
    labels = np.argmin(dists, axis=1)
    
    color_matrix = labels.reshape((target_height, target_width)).tolist()
    
    return {
        "status": "success",
        "width": target_width,
        "height": target_height,
        "num_colors": len(palette),
        "palette": palette,
        "color_matrix": color_matrix
    }

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
