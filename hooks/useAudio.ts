"use client"

import { useRef, useCallback, useEffect, useState } from "react"
import { CONFIG } from "@/lib/config"

declare global {
  interface Window {
    webkitAudioContext: typeof AudioContext
  }
}

export function useAudio(isWorking: boolean) {
  const [ambientEnabled, setAmbientEnabled] = useState(true)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const audioContextRef = useRef<AudioContext | null>(null)
  const audioSourceRef = useRef<MediaElementAudioSourceNode | null>(null)
  const audioGainRef = useRef<GainNode | null>(null)
  // Ref mirror so callbacks always see current value without being recreated
  const ambientEnabledRef = useRef(true)

  useEffect(() => {
    ambientEnabledRef.current = ambientEnabled
  }, [ambientEnabled])

  const initAudio = useCallback(() => {
    if (audioRef.current) return
    audioRef.current = new Audio("/sounds/ambient.mp3")
    audioRef.current.loop = true
    audioRef.current.volume = CONFIG.AMBIENT_VOLUME
    audioRef.current.preload = "auto"
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext
      if (AudioCtx) {
        audioContextRef.current = new AudioCtx()
        audioSourceRef.current = audioContextRef.current.createMediaElementSource(audioRef.current)
        audioGainRef.current = audioContextRef.current.createGain()
        audioSourceRef.current.connect(audioGainRef.current)
        audioGainRef.current.connect(audioContextRef.current.destination)
        audioGainRef.current.gain.value = CONFIG.AMBIENT_VOLUME
      }
    } catch {
      // Standard HTML5 audio will be used as fallback
    }
  }, [])

  const fadeOutAudio = useCallback(() => {
    const audio = audioRef.current
    if (!audio) return
    if (audioContextRef.current && audioGainRef.current) {
      const now = audioContextRef.current.currentTime
      audioGainRef.current.gain.setValueAtTime(audioGainRef.current.gain.value, now)
      audioGainRef.current.gain.linearRampToValueAtTime(0, now + CONFIG.AUDIO_FADE_DURATION)
      setTimeout(() => {
        audio.pause()
        audio.currentTime = 0
      }, CONFIG.AUDIO_FADE_DURATION * 1000)
    } else {
      let volume = audio.volume
      const fadeInterval = setInterval(() => {
        volume = Math.max(0, volume - 0.05)
        audio.volume = volume
        if (volume <= 0) {
          clearInterval(fadeInterval)
          audio.pause()
          audio.currentTime = 0
        }
      }, 100)
    }
  }, [])

  const playAudio = useCallback(async () => {
    if (!audioRef.current || !ambientEnabledRef.current) return
    try {
      if (audioContextRef.current?.state === "suspended") {
        await audioContextRef.current.resume()
      }
      if (audioGainRef.current) {
        audioGainRef.current.gain.value = CONFIG.AMBIENT_VOLUME
      } else {
        audioRef.current.volume = CONFIG.AMBIENT_VOLUME
      }
      if (audioRef.current.paused) {
        audioRef.current.currentTime = 0
        audioRef.current.play().catch(() => {
          document.addEventListener("click", () => audioRef.current?.play(), { once: true })
        })
      }
    } catch {
      // Audio play failed
    }
  }, [])

  const toggleAmbient = useCallback(async () => {
    const newEnabled = !ambientEnabledRef.current
    setAmbientEnabled(newEnabled)
    localStorage.setItem("warpomodoro-ambient", newEnabled.toString())

    if (newEnabled) {
      if (!audioRef.current) initAudio()
      try {
        if (audioContextRef.current?.state === "suspended") {
          await audioContextRef.current.resume()
        }
        if (audioRef.current) {
          audioRef.current.currentTime = 0
          if (audioGainRef.current && audioContextRef.current) {
            const now = audioContextRef.current.currentTime
            audioGainRef.current.gain.setValueAtTime(0, now)
            audioGainRef.current.gain.linearRampToValueAtTime(
              CONFIG.AMBIENT_VOLUME,
              now + CONFIG.AUDIO_FADE_DURATION,
            )
          } else {
            audioRef.current.volume = CONFIG.AMBIENT_VOLUME
          }
          audioRef.current.play().catch(() => {
            document.addEventListener("click", () => audioRef.current?.play(), { once: true })
          })
        }
      } catch {
        // Audio resume failed
      }
    } else {
      fadeOutAudio()
    }
  }, [initAudio, fadeOutAudio])

  // Load preference from localStorage
  useEffect(() => {
    const saved = localStorage.getItem("warpomodoro-ambient")
    if (saved !== null) {
      const enabled = saved === "true"
      setAmbientEnabled(enabled)
      ambientEnabledRef.current = enabled
    }
  }, [])

  // Initialize and clean up
  useEffect(() => {
    initAudio()
    return () => {
      fadeOutAudio()
      if (audioContextRef.current?.state !== "closed") {
        audioContextRef.current?.close()
      }
    }
  }, [initAudio, fadeOutAudio])

  // Unlock audio context on any user interaction
  useEffect(() => {
    const unlock = async () => {
      if (audioContextRef.current?.state === "suspended") {
        await audioContextRef.current.resume()
      }
    }
    document.addEventListener("click", unlock)
    return () => document.removeEventListener("click", unlock)
  }, [])

  // React to working state changes
  useEffect(() => {
    if (isWorking && ambientEnabled) {
      playAudio()
    } else if (!isWorking && audioRef.current && ambientEnabled && !audioRef.current.paused) {
      fadeOutAudio()
    }
  }, [isWorking, ambientEnabled, playAudio, fadeOutAudio])

  return { ambientEnabled, toggleAmbient, fadeOutAudio }
}
