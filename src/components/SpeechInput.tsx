import React, { useEffect, useRef, useState } from 'react'

type Props = {
  onSubmit: (text: string) => void
  onSpeechChange?: (text: string) => void
}

export default function SpeechInput({ onSubmit, onSpeechChange }: Props) {
  const [listening, setListening] = useState(false)
  const [text, setText] = useState('')
  const recognitionRef = useRef<any>(null)
  const committedTextRef = useRef('')

  useEffect(() => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    if (!SpeechRecognition) return
    const r = new SpeechRecognition()
    r.lang = 'zh-CN'
    r.interimResults = true
    r.onresult = (ev: any) => {
      const result = ev.results[ev.results.length - 1]
      const transcript = Array.from(result)
        .map((item: any) => item[0].transcript)
        .join(' ')
        .trim()

      if (result.isFinal) {
        committedTextRef.current = committedTextRef.current
          ? `${committedTextRef.current} ${transcript}`.trim()
          : transcript
        setText(committedTextRef.current)
      } else {
        const preview = committedTextRef.current
          ? `${committedTextRef.current} ${transcript}`.trim()
          : transcript
        setText(preview)
      }
    }
    r.onend = () => setListening(false)
    recognitionRef.current = r
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    onSpeechChange?.(text)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text])

  function start() {
    const r = recognitionRef.current
    if (r) {
      setText('')
      committedTextRef.current = ''
      setListening(true)
      r.start()
    } else {
      alert('当前浏览器不支持 Web Speech API，请使用 Chrome 或 Edge')
    }
  }

  function stop() {
    const r = recognitionRef.current
    if (r) r.stop()
    setListening(false)
  }

  return (
    <div className="speech-input">
      <label>语音或文字描述旅行需求</label>
      <textarea
        value={text}
        onChange={(e) => {
          setText(e.target.value)
          committedTextRef.current = e.target.value
        }}
        rows={4}
        placeholder="请用自然语言描述目的地、天数、预算、偏好等信息"
      />
      <div className="controls">
        <button className="btn" type="button" onClick={() => (listening ? stop() : start())}>{listening ? '停止录音' : '开始语音'}</button>
        <button
          className="btn ghost"
          type="button"
          onClick={() => {
            setText('')
            committedTextRef.current = ''
          }}
        >
          清空内容
        </button>
        <button
          className="btn"
          type="button"
          onClick={() => {
            const trimmed = text.trim()
            if (!trimmed) return
            committedTextRef.current = trimmed
            onSubmit(trimmed)
          }}
          disabled={!text.trim()}
        >
          应用语音描述
        </button>
      </div>
      <div className="hint">语音内容会在提交表单时与下方选项合并成同一提示词；如有冲突，以语音描述为准。示例：”想去日本东京 5 天，预算 1 万元，偏好美食和动漫“。</div>
    </div>
  )
}
