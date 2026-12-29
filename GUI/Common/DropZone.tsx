import { useRef, useState, type DragEvent, type ReactNode } from 'react';
import { UploadCloud } from 'lucide-react';

export interface DropZoneProps {
  onDropFiles: (files: File[]) => void;
  label?: string;
  className?: string;
  children?: ReactNode;
}

export function DropZone({
  onDropFiles,
  label = 'Drop files to add',
  className = '',
  children,
}: DropZoneProps) {
  const depthRef = useRef(0);
  const [dragging, setDragging] = useState(false);

  const handleDragEnter = (e: DragEvent<HTMLDivElement>) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    depthRef.current += 1;
    setDragging(true);
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    depthRef.current = Math.max(0, depthRef.current - 1);
    if (depthRef.current === 0) {
      setDragging(false);
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    depthRef.current = 0;
    setDragging(false);
    const files = Array.from(e.dataTransfer.files);
    if (files.length > 0) {
      onDropFiles(files);
    }
  };

  return (
    <div
      className={`rd-dropzone ${dragging ? 'is-dragover' : ''} ${className}`.trim()}
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {children}
      {dragging && (
        <div className="rd-dropzone-overlay">
          <UploadCloud size={28} strokeWidth={1.8} />
          <span>{label}</span>
        </div>
      )}
    </div>
  );
}
