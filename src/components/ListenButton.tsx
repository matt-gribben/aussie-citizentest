import { useEffect, useRef, useState } from 'react'
import './components.css'

export interface ListenButtonProps {
  text: string
  rate?: number
  label?: string
}

/** Renders null when window.speechSynthesis is unavailable. */
export function ListenButton({ text, rate = 1, label = 'Listen' }: ListenButtonProps) {
  const [speaking, setSpeaking] = useState(false)
  const currentRef = useRef<SpeechSynthesisUtterance | null>(null)
  const supported = 'speechSynthesis' in window

  // Stop any speech when the button unmounts.
  useEffect(() => {
    return () => {
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel()
      }
      currentRef.current = null
    }
  }, [])

  if (!supported) return null

  function handleClick() {
    const synth = window.speechSynthesis
    if (speaking) {
      synth.cancel()
      currentRef.current = null
      setSpeaking(false)
      return
    }

    synth.cancel()
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = 'en-AU'
    utterance.rate = rate
    const finish = () => {
      // Only reset if this utterance is still the current one; a cancelled
      // utterance can fire its end event after a newer one has started.
      if (currentRef.current === utterance) {
        currentRef.current = null
        setSpeaking(false)
      }
    }
    utterance.onend = finish
    utterance.onerror = finish
    currentRef.current = utterance
    setSpeaking(true)
    synth.speak(utterance)
  }

  return (
    <button type="button" className="btn btn--secondary listen-button" aria-pressed={speaking} onClick={handleClick}>
      {speaking ? 'Stop' : label}
    </button>
  )
}
