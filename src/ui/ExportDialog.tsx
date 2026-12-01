import { Copy, Download, FileArchive, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { buildFiles, validate } from '../export/bundle';
import { safeFileName } from '../export/common';
import { useStore } from '../model/store';

export function download(name: string, content: string | Blob, type = 'text/plain') {
  const blob = typeof content === 'string' ? new Blob([content], { type }) : content;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function ExportDialog({ onClose }: { onClose: () => void }) {
  const project = useStore((s) => s.project);
  const showToast = useStore((s) => s.showToast);
  const [vid, setVid] = useState('');
  const files = useMemo(() => buildFiles(project, vid.trim()), [project, vid]);
  const issues = useMemo(() => validate(project), [project]);
  const [active, setActive] = useState(0);
  const file = files[Math.min(active, files.length - 1)];

  const zip = async () => {
    const { default: JSZip } = await import('jszip');
    const z = new JSZip();
    for (const f of files) z.file(f.path, f.content);
    z.file('project.st-ui.json', JSON.stringify(project, null, 2));
    download(`${safeFileName(project.name)}-smartthings.zip`, await z.generateAsync({ type: 'blob' }));
  };

  const copy = async () => {
    await navigator.clipboard.writeText(file.content);
    showToast('복사했습니다.');
  };

  return (
    <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal wide-modal">
        <div className="modal-head">
          <h2>Export</h2>
          <button type="button" className="icon-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        {issues.length > 0 && (
          <ul className="issues">
            {issues.map((x, i) => (
              <li key={i} className={x.level}>
                {x.level === 'error' ? '오류' : '확인'} · {x.msg}
              </li>
            ))}
          </ul>
        )}

        <div className="ex-body">
          <div className="ex-files">
            {files.map((f, i) => (
              <button key={f.path} type="button" className={i === active ? 'active' : ''} onClick={() => setActive(i)}>
                <div>{f.title}</div>
                <div className="mono muted small">{f.path}</div>
              </button>
            ))}
            <label className="field vid">
              <span className="field-label">vid (있으면 입력)</span>
              <input className="mono" value={vid} placeholder="device-config 등록 후 받은 vid" onChange={(e) => setVid(e.target.value)} />
              <span className="field-hint">입력하면 프로필 metadata에 들어갑니다.</span>
            </label>
          </div>
          <div className="ex-code">
            <div className="ex-code-bar">
              <span className="mono">{file.path}</span>
              <div className="spacer" />
              <button type="button" onClick={copy}>
                <Copy size={14} /> 복사
              </button>
              <button type="button" onClick={() => download(file.path.split('/').pop()!, file.content)}>
                <Download size={14} /> 받기
              </button>
            </div>
            <pre>{file.content}</pre>
          </div>
        </div>

        <div className="modal-foot">
          <span className="muted small">ZIP에는 위 파일 전부와 다시 편집할 수 있는 project.st-ui.json이 들어갑니다.</span>
          <div className="spacer" />
          <button type="button" className="primary" onClick={zip}>
            <FileArchive size={15} /> ZIP 다운로드
          </button>
        </div>
      </div>
    </div>
  );
}
