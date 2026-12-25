import { Upload } from 'lucide-react';
import { useState, type DragEvent } from 'react';
import type { DetectedFormat, InputFormat } from '../types/playlist';
import { FORMAT_SAMPLES } from '../utils/samples';

interface VideoInputCardProps {
  rawInput: string;
  onRawInputChange: (val: string) => void;
  format: InputFormat;
  onFormatChange: (fmt: InputFormat) => void;
  detectedFormat: DetectedFormat;
  parseError?: string;
  suggestedPlaylistName?: string;
  canApplySuggestedName: boolean;
  onApplySuggestedName: (name: string) => void;
}

const FORMAT_OPTIONS: Array<{ value: InputFormat; label: string }> = [
  { value: 'auto', label: '자동 감지' },
  { value: 'text', label: 'Text' },
  { value: 'markdown', label: 'Markdown' },
  { value: 'html', label: 'HTML' },
  { value: 'json', label: 'JSON' },
];

const DETECTED_LABELS: Record<DetectedFormat, string> = {
  text: 'Text',
  markdown: 'Markdown',
  html: 'HTML',
  json: 'JSON',
};

export function VideoInputCard({
  rawInput,
  onRawInputChange,
  format,
  onFormatChange,
  detectedFormat,
  parseError,
  suggestedPlaylistName,
  canApplySuggestedName,
  onApplySuggestedName,
}: VideoInputCardProps) {
  const [dragging, setDragging] = useState(false);

  const readFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onRawInputChange(reader.result);
      }
    };
    reader.readAsText(file);
  };

  const handleDrop = (e: DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) readFile(file);
  };

  return (
    <section className="card">
      <div className="card-body">
        <div className="card-header">
          <h2 className="section-title">2. 영상 목록 입력</h2>
          <span className="badge">
            {format === 'auto' ? '자동 감지' : '수동'}: {DETECTED_LABELS[detectedFormat]}
          </span>
        </div>

        <div className="pill-row" role="group" aria-label="입력 형식 선택">
          {FORMAT_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              className={`pill-btn ${format === opt.value ? 'active' : ''}`}
              onClick={() => onFormatChange(opt.value)}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="sample-row">
          <span>샘플 불러오기:</span>
          {(['text', 'markdown', 'html', 'json'] as DetectedFormat[]).map((sampleFmt) => (
            <button
              key={sampleFmt}
              type="button"
              className="btn btn-secondary btn-xs"
              onClick={() => onRawInputChange(FORMAT_SAMPLES[sampleFmt])}
            >
              {DETECTED_LABELS[sampleFmt]}
            </button>
          ))}
        </div>

        <textarea
          id="video-raw-input"
          rows={9}
          value={rawInput}
          onChange={(e) => onRawInputChange(e.target.value)}
          placeholder="여기에 영상 이름과 YouTube URL 목록을 붙여넣으세요 (Text, Markdown, HTML, JSON 모두 지원)"
          className="textarea textarea-mono"
        />

        {parseError && (
          <div className="alert-banner alert-error" role="alert">
            <span>{parseError}</span>
          </div>
        )}

        {suggestedPlaylistName && canApplySuggestedName && (
          <div className="alert-banner alert-info">
            <span>
              JSON에서 재생목록 이름 <strong>"{suggestedPlaylistName}"</strong>을(를) 찾았습니다.
            </span>
            <button
              type="button"
              className="btn btn-secondary btn-xs"
              onClick={() => onApplySuggestedName(suggestedPlaylistName)}
            >
              이름에 적용
            </button>
          </div>
        )}

        <label
          htmlFor="file-upload-input"
          className={`dropzone ${dragging ? 'dragging' : ''}`}
          style={{ display: 'block' }}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
        >
          <input
            id="file-upload-input"
            type="file"
            accept=".txt,.md,.html,.htm,.json"
            style={{ display: 'none' }}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) readFile(file);
              e.target.value = '';
            }}
          />
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Upload size={14} />
            <span>
              <strong>파일 선택</strong> 또는 드래그 앤 드롭 (<code>.txt</code>, <code>.md</code>,{' '}
              <code>.html</code>, <code>.json</code>)
            </span>
          </div>
        </label>
      </div>
    </section>
  );
}
