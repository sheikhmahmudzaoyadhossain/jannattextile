'use client';

import React from 'react';
import { LoomParamsPanel } from '@/components/cad/LoomParamsPanel';
import { WeaveCanvasDraft } from '@/components/cad/WeaveCanvasDraft';

export const WeaveEditorView: React.FC = () => {
  return (
    <div className="flex h-full w-full overflow-hidden">
      <LoomParamsPanel />
      <div className="flex-1 h-full overflow-hidden">
        <WeaveCanvasDraft />
      </div>
    </div>
  );
};
