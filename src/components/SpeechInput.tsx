import React, { useEffect, useRef, useState } from 'react'

type Props = {
  onSubmit: (text: string) => void
  onSpeechChange?: (text: string) => void
}

export default function SpeechInput({ onSubmit, onSpeechChange }: Props) {
  const [listening, setListening] = useState(false)
  const [text, setText] = useState('')
  const recognitionRef = useRef<any>(null)

  useEffect(() => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    if (!SpeechRecognition) return
    const r = new SpeechRecognition()
    r.lang = 'zh-CN'
    r.interimResults = true
    r.onresult = (ev: any) => {
      const result = ev.results[ev.results.length - 1]
      const t = Array.from(result).map((item: any) => item[0].transcript).join('')
      if (result.isFinal) {
        setText((prev) => (prev ? prev + ' ' + t : t))
        onSpeechChange && onSpeechChange(text ? text + ' ' + t : t)
      } else {
        onSpeechChange && onSpeechChange((text ? text + ' ' : '') + t)
      }
    }
    r.onend = () => setListening(false)
    recognitionRef.current = r
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function start() {
    const r = recognitionRef.current
    if (r) {
      setText('')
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
      <label>语音或文字输入旅行需求</label>
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={4} placeholder="例如：我想去日本，5天，预算1万元，喜欢美食和动漫，带孩子" />
      <div className="controls">
        <button className="btn" onClick={() => (listening ? stop() : start())}>{listening ? '停止' : '开始语音'}</button>
        <button className="btn" onClick={() => onSubmit(text)}>提交生成行程</button>
      </div>
      <div className="hint">示例短语："去日本 5 天 预算 1 万元 喜欢美食 带孩子"</div>
    </div>
  )
}
