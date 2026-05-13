"use client"

import { useRef, useCallback, useEffect } from "react"
import type { RefObject } from "react"
import { CONFIG } from "@/lib/config"
import { THEMES, hexToRgb, type ThemeKey } from "@/lib/themes"

interface Star {
  x: number
  y: number
  z: number
  prevX?: number
  prevY?: number
  hasValidPrev: boolean
  twinkle?: number
  twinkleSpeed?: number
  twinkleIntensity?: number
  baseSize?: number
  colorType?: "primary" | "secondary"
}

export type TimerState = "idle" | "working" | "paused" | "workComplete" | "break" | "breakComplete"

interface UseStarfieldOptions {
  canvasRef: RefObject<HTMLCanvasElement | null>
  timerState: TimerState
  currentTheme: ThemeKey
  cruiseMode: boolean
  workElapsedRef: RefObject<number>
  startTimeRef: RefObject<number>
  onWorkComplete: () => void
  onBreakComplete: () => void
}

export function useStarfield({
  canvasRef,
  timerState,
  currentTheme,
  cruiseMode,
  workElapsedRef,
  startTimeRef,
  onWorkComplete,
  onBreakComplete,
}: UseStarfieldOptions) {
  const animationRef = useRef<number | undefined>(undefined)
  const starsRef = useRef<Star[]>([])
  // Refs so the animation loop always reads current values without dep-triggered restarts
  const timerStateRef = useRef(timerState)
  const currentThemeRef = useRef(currentTheme)
  const cruiseModeRef = useRef(cruiseMode)
  const onWorkCompleteRef = useRef(onWorkComplete)
  const onBreakCompleteRef = useRef(onBreakComplete)

  useEffect(() => { timerStateRef.current = timerState }, [timerState])
  useEffect(() => { currentThemeRef.current = currentTheme }, [currentTheme])
  useEffect(() => { cruiseModeRef.current = cruiseMode }, [cruiseMode])
  useEffect(() => { onWorkCompleteRef.current = onWorkComplete }, [onWorkComplete])
  useEffect(() => { onBreakCompleteRef.current = onBreakComplete }, [onBreakComplete])

  const initStars = useCallback(() => {
    const stars: Star[] = []
    for (let i = 0; i < CONFIG.NUM_STARS; i++) {
      stars.push({
        x: (Math.random() - 0.5) * 2000,
        y: (Math.random() - 0.5) * 2000,
        z: Math.random() * 1000,
        hasValidPrev: false,
        twinkle: Math.random() * Math.PI * 2,
        twinkleSpeed: 0.01 + Math.random() * 0.02,
        twinkleIntensity: 0.3 + Math.random() * 0.4,
        baseSize: Math.random() * 2 + 0.5,
        colorType: Math.random() > 0.7 ? "secondary" : "primary",
      })
    }
    starsRef.current = stars
  }, [])

  const animate = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext("2d")
    if (!ctx) return

    const width = canvas.width
    const height = canvas.height
    const centerX = width / 2
    const centerY = height / 2

    const state = timerStateRef.current
    const theme = THEMES[currentThemeRef.current] || THEMES.CORE
    const cruise = cruiseModeRef.current

    ctx.fillStyle = theme.background
    ctx.fillRect(0, 0, width, height)

    const currentTime = Date.now()
    const elapsed = currentTime - startTimeRef.current
    const time = currentTime / 1000

    let speed = CONFIG.STAR_SPEED_MIN
    let isExitingWarp = false

    if (state === "idle") {
      speed = CONFIG.IDLE_SPEED
    } else if (state === "working") {
      if (cruise) {
        speed = CONFIG.CRUISE_SPEED
      } else {
        const totalElapsed = workElapsedRef.current + elapsed
        const accelerationProgress = Math.min(totalElapsed / CONFIG.ACCELERATION_TIME, 1)
        const easedProgress = accelerationProgress * accelerationProgress * (3 - 2 * accelerationProgress)
        const dramaticProgress = easedProgress * easedProgress
        speed = CONFIG.IDLE_SPEED + (CONFIG.STAR_SPEED_MAX - CONFIG.IDLE_SPEED) * dramaticProgress

        if (totalElapsed >= CONFIG.WORK_DURATION) {
          onWorkCompleteRef.current()
        }
      }
    } else if (state === "workComplete") {
      speed = 0.2
    } else if (state === "break") {
      const exitProgress = Math.min(elapsed / CONFIG.EXIT_ANIMATION_TIME, 1)
      if (exitProgress < 1) {
        isExitingWarp = true
        const easedExit = 1 - Math.pow(1 - exitProgress, 3)
        const totalElapsed = workElapsedRef.current
        const accelerationProgress = Math.min(totalElapsed / CONFIG.ACCELERATION_TIME, 1)
        const easedProgress = accelerationProgress * accelerationProgress * (3 - 2 * accelerationProgress)
        const dramaticProgress = easedProgress * easedProgress
        const startingSpeed = CONFIG.IDLE_SPEED + (CONFIG.STAR_SPEED_MAX - CONFIG.IDLE_SPEED) * dramaticProgress
        speed = startingSpeed * (1 - easedExit * 0.98)
      } else {
        speed = 0.05
      }
      if (elapsed >= CONFIG.BREAK_DURATION) {
        onBreakCompleteRef.current()
      }
    } else if (state === "breakComplete") {
      speed = 0.05
    }

    const trailIntensity = Math.min(speed / CONFIG.STAR_SPEED_MAX, 1.0)
    const maxTrailLength = CONFIG.TRAIL_LENGTH_BASE + trailIntensity * CONFIG.TRAIL_LENGTH_MULTIPLIER

    starsRef.current.forEach((star) => {
      if (star.twinkle !== undefined && star.twinkleSpeed !== undefined) {
        star.twinkle += star.twinkleSpeed
      }

      const currentX = (star.x / star.z) * 120 + centerX
      const currentY = (star.y / star.z) * 120 + centerY

      if (state === "break" || state === "breakComplete") {
        if (isExitingWarp) {
          const exitProgress = Math.min(elapsed / CONFIG.EXIT_ANIMATION_TIME, 1)
          const collapseForce = exitProgress * 0.3
          star.x += (centerX - currentX) * collapseForce * 0.01
          star.y += (centerY - currentY) * collapseForce * 0.01
          star.z -= speed
        }
        // During break after exit animation, stars stay still
      } else {
        star.z -= speed
      }

      if (star.z <= 1) {
        star.x = (Math.random() - 0.5) * 2000
        star.y = (Math.random() - 0.5) * 2000
        star.z = Math.random() * 800 + CONFIG.STAR_RESPAWN_DISTANCE
        star.hasValidPrev = false
        star.colorType = Math.random() > 0.7 ? "secondary" : "primary"
      }

      const x = (star.x / star.z) * 120 + centerX
      const y = (star.y / star.z) * 120 + centerY

      if (x >= -100 && x <= width + 100 && y >= -100 && y <= height + 100) {
        const baseSize = Math.max((1 - star.z / 1000) * 3.0, 0.4)
        let starColor = star.colorType === "secondary" ? theme.starsSecondary : theme.stars
        let size = baseSize
        let opacity = 1

        if (state === "workComplete" && star.twinkle !== undefined && star.twinkleIntensity !== undefined) {
          const twinkle1 = Math.sin(star.twinkle)
          const twinkle2 = Math.sin(star.twinkle * 1.5) * 0.5
          const twinkle3 = Math.sin(star.twinkle * 0.7) * 0.3
          const combinedTwinkle = (twinkle1 + twinkle2 + twinkle3) / 2.5
          const twinkleFactor = 0.5 + (combinedTwinkle + 1) * star.twinkleIntensity
          size = baseSize * twinkleFactor
          opacity = 0.4 + twinkleFactor * 0.6

          const colorShift = Math.sin(star.twinkle * 0.5) * 0.1
          const starColorRgb = hexToRgb(starColor)
          const parts = starColorRgb.split(",").map((n) => parseInt(n.trim(), 10))
          if (parts.length === 3 && parts.every((v) => !isNaN(v))) {
            const [r, g, b] = parts.map((v) => Math.max(0, Math.min(255, Math.round(v + colorShift * 20))))
            starColor = `rgb(${r}, ${g}, ${b})`
          }
        }

        if (
          speed > 0.5 &&
          star.hasValidPrev &&
          star.prevX !== undefined &&
          star.prevY !== undefined &&
          (state === "working" || isExitingWarp)
        ) {
          const distance = Math.sqrt(Math.pow(x - star.prevX, 2) + Math.pow(y - star.prevY, 2))
          if (distance < maxTrailLength && distance > 0.3) {
            ctx.beginPath()
            ctx.moveTo(star.prevX, star.prevY)
            ctx.lineTo(x, y)
            const gradient = ctx.createLinearGradient(star.prevX, star.prevY, x, y)
            const baseOpacity = Math.min(speed / 8, 0.95)
            const starColorRgb = hexToRgb(starColor)
            if (isExitingWarp) {
              const exitProgress = Math.min(elapsed / CONFIG.EXIT_ANIMATION_TIME, 1)
              const exitFade = 1 - exitProgress * 0.7
              gradient.addColorStop(0, `rgba(${starColorRgb}, ${baseOpacity * 0.1 * exitFade})`)
              gradient.addColorStop(1, `rgba(${starColorRgb}, ${baseOpacity * exitFade})`)
            } else {
              gradient.addColorStop(0, `rgba(${starColorRgb}, ${baseOpacity * 0.1})`)
              gradient.addColorStop(1, `rgba(${starColorRgb}, ${baseOpacity})`)
            }
            ctx.strokeStyle = gradient
            ctx.lineWidth = Math.max(size * 2, 2.0)
            ctx.stroke()
          }
        }

        ctx.beginPath()
        ctx.arc(x, y, size, 0, Math.PI * 2)
        ctx.fillStyle = `${starColor}${Math.floor(opacity * 255).toString(16).padStart(2, "0")}`
        ctx.fill()
      }

      star.prevX = x
      star.prevY = y
      star.hasValidPrev = true
    })

    if (isExitingWarp && elapsed < 300) {
      const flashOpacity = (1 - elapsed / 300) * 0.15
      ctx.fillStyle = `rgba(255, 255, 255, ${flashOpacity})`
      ctx.fillRect(0, 0, width, height)
    }

    // Suppress unused variable warning - time is available for future use
    void time

    animationRef.current = requestAnimationFrame(animate)
  }, [canvasRef, workElapsedRef, startTimeRef])

  // Canvas resize handler
  useEffect(() => {
    initStars()
    const handleResize = () => {
      if (canvasRef.current) {
        canvasRef.current.width = window.innerWidth
        canvasRef.current.height = window.innerHeight
      }
    }
    handleResize()
    window.addEventListener("resize", handleResize)
    return () => window.removeEventListener("resize", handleResize)
  }, [initStars, canvasRef])

  // Animation loop
  useEffect(() => {
    animationRef.current = requestAnimationFrame(animate)
    return () => {
      if (animationRef.current !== undefined) {
        cancelAnimationFrame(animationRef.current)
      }
    }
  }, [animate])
}
