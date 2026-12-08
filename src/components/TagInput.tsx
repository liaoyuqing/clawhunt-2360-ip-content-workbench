import { useState } from 'react';
import { Button, Input, Tag } from 'tdesign-react';
import { TAG_MAX_LENGTH } from '../lib/model';
import { tryAddTag } from '../lib/tags';

export interface TagInputProps {
  value: string[];
  limit: number;
  onChange: (next: string[]) => void;
  placeholder?: string;
  testId: string;
  error?: string;
  hint?: string;
}

const REASON_TEXT: Record<string, string> = {
  empty: '请输入内容',
  duplicate: '该标签已存在',
  limit: '已达到数量上限',
  tooLong: `单个标签不超过 ${TAG_MAX_LENGTH} 个字符`,
};

export function TagInput({ value, limit, onChange, placeholder, testId, error, hint }: TagInputProps) {
  const [draft, setDraft] = useState('');
  const [localError, setLocalError] = useState('');

  const commit = () => {
    const result = tryAddTag(value, draft, { limit });
    if (!result.ok) {
      setLocalError(REASON_TEXT[result.reason] ?? '无法添加');
      return;
    }
    setLocalError('');
    setDraft('');
    onChange(result.tags);
  };

  return (
    <div className="tag-input" data-testid={testId}>
      <div className="tag-input__tags">
        {value.map((tag) => (
          <Tag
            key={tag}
            theme="primary"
            variant="light"
            closable
            onClose={() => onChange(value.filter((item) => item !== tag))}
          >
            {tag}
          </Tag>
        ))}
      </div>
      <div className="tag-input__row">
        <Input
          value={draft}
          placeholder={placeholder}
          onChange={(next) => setDraft(String(next ?? ''))}
          onEnter={commit}
          data-testid={`${testId}-input`}
        />
        <Button variant="outline" onClick={commit} data-testid={`${testId}-add`}>
          添加
        </Button>
      </div>
      <div className="tag-input__meta">
        <span className={value.length >= limit ? 'tag-input__count tag-input__count--full' : 'tag-input__count'}>
          {value.length}/{limit}
        </span>
        {hint ? <span className="field__hint">{hint}</span> : null}
      </div>
      {localError ? <div className="field__error">{localError}</div> : null}
      {error ? <div className="field__error">{error}</div> : null}
    </div>
  );
}
