"use client"

import { useState, useRef, useEffect, useCallback } from "react"
import { Rajdhani } from "next/font/google"
import { CONFIG } from "@/lib/config"
import { THEMES, type ThemeKey } from "@/lib/themes"
import { useAudio } from "@/hooks/useAudio"
import { useStarfield, type TimerState } from "@/hooks/useStarfield"

const rajdhani = Rajdhani({ weight: "600", subsets: ["latin"] })

const SESSION_KEYS = {
  completedSessions: "warpomodoro-completed-sessions",
  theme: "warpomodoro-theme",
  ambient: "warpomodoro-ambient",
  workStart: "warpomodoro-work-start",
  prevElapsed: "warpomodoro-prev-elapsed",
} as const

export default function WarPomodoro() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const startTimeRef = useRef<number>(0)
  const workElapsedRef = useRef<number>(0)

  const [state, setState] = useState<TimerState>("idle")
  const [completedSessions, setCompletedSessions] = useState(0)
  const [timerTick, setTimerTick] = useState(0)
  const [showProgress, setShowProgress] = useState(false)
  const [showControls, setShowControls] = useState(false)
  const [controlsVisible, setControlsVisible] = useState(true)
  const [currentTheme, setCurrentTheme] = useState<ThemeKey>("CORE")
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 })
  const [cruiseMode, setCruiseMode] = useState(false)

  const { ambientEnabled, toggleAmbient, fadeOutAudio } = useAudio(state === "working")

  // ── Callbacks for starfield ─────────────────────────────────────────────────

  const handleWorkComplete = useCallback(() => {
    setState("workComplete")
    setShowControls(false)
    setCompletedSessions((prev) => {
      const next = prev + 1
      localStorage.setItem(SESSION_KEYS.completedSessions, next.toString())
      return next
    })
    workElapsedRef.current = 0
    localStorage.removeItem(SESSION_KEYS.workStart)
    localStorage.removeItem(SESSION_KEYS.prevElapsed)
    fadeOutAudio()
  }, [fadeOutAudio])

  const handleBreakComplete = useCallback(() => {
    setState("breakComplete")
  }, [])

  useStarfield({
    canvasRef,
    timerState: state,
    currentTheme,
    cruiseMode,
    workElapsedRef,
    startTimeRef,
    onWorkComplete: handleWorkComplete,
    onBreakComplete: handleBreakComplete,
  })

  // ── Timer tick for display updates ──────────────────────────────────────────

  useEffect(() => {
    if (state !== "working" && state !== "break") return
    const id = setInterval(() => setTimerTick((t) => t + 1), 1000)
    return () => clearInterval(id)
  }, [state])

  // ── Reset UI state when leaving working ─────────────────────────────────────

  useEffect(() => {
    if (state !== "working") {
      setShowControls(false)
      setControlsVisible(true)
    }
  }, [state])

  // ── Load persisted state ────────────────────────────────────────────────────

  useEffect(() => {
    const savedCompleted = localStorage.getItem(SESSION_KEYS.completedSessions)
    if (savedCompleted) setCompletedSessions(parseInt(savedCompleted, 10))

    const savedTheme = localStorage.getItem(SESSION_KEYS.theme) as ThemeKey
    if (savedTheme && THEMES[savedTheme]) setCurrentTheme(savedTheme)

    // Restore an in-progress work session
    const savedWorkStart = localStorage.getItem(SESSION_KEYS.workStart)
    const savedPrevElapsed = localStorage.getItem(SESSION_KEYS.prevElapsed)
    if (savedWorkStart) {
      const prevElapsed = savedPrevElapsed ? parseInt(savedPrevElapsed, 10) : 0
      const totalElapsed = prevElapsed + (Date.now() - parseInt(savedWorkStart, 10))
      if (totalElapsed < CONFIG.WORK_DURATION) {
        workElapsedRef.current = totalElapsed
        startTimeRef.current = Date.now()
        setState("working")
        setShowControls(true)
        setControlsVisible(true)
      } else {
        localStorage.removeItem(SESSION_KEYS.workStart)
        localStorage.removeItem(SESSION_KEYS.prevElapsed)
      }
    }
  }, [])

  // ── Actions ─────────────────────────────────────────────────────────────────

  const startWork = useCallback(() => {
    workElapsedRef.current = 0
    startTimeRef.current = Date.now()
    localStorage.setItem(SESSION_KEYS.workStart, startTimeRef.current.toString())
    localStorage.removeItem(SESSION_KEYS.prevElapsed)
    setState("working")
    setShowControls(true)
    setControlsVisible(true)
    setShowProgress(false)
  }, [])

  const resumeWork = useCallback(() => {
    startTimeRef.current = Date.now()
    setState("working")
    setShowControls(true)
    setControlsVisible(true)
    setShowProgress(false)
    // Persist the resumed session
    localStorage.setItem(SESSION_KEYS.workStart, startTimeRef.current.toString())
    localStorage.setItem(SESSION_KEYS.prevElapsed, workElapsedRef.current.toString())
  }, [])

  const takeBreak = useCallback(() => {
    if (state !== "working") return
    workElapsedRef.current += Date.now() - startTimeRef.current
    setState("break")
    startTimeRef.current = Date.now()
    setShowControls(false)
    localStorage.removeItem(SESSION_KEYS.workStart)
    localStorage.removeItem(SESSION_KEYS.prevElapsed)
    if (ambientEnabled) fadeOutAudio()
  }, [state, ambientEnabled, fadeOutAudio])

  const endSession = useCallback(() => {
    if (state !== "working") return
    setState("idle")
    setShowControls(false)
    workElapsedRef.current = 0
    localStorage.removeItem(SESSION_KEYS.workStart)
    localStorage.removeItem(SESSION_KEYS.prevElapsed)
    if (ambientEnabled) fadeOutAudio()
  }, [state, ambientEnabled, fadeOutAudio])

  const returnToIdle = useCallback(() => {
    setState("idle")
    setShowControls(false)
    workElapsedRef.current = 0
  }, [])

  // ── Keyboard shortcuts ───────────────────────────────────────────────────────

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      // Ignore if focus is on an interactive element
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLButtonElement) return

      switch (e.key) {
        case " ":
        case "Enter":
          e.preventDefault()
          if (state === "idle") startWork()
          else if (state === "break" || state === "breakComplete") resumeWork()
          else if (state === "workComplete") returnToIdle()
          break
        case "b":
        case "B":
          if (state === "working") takeBreak()
          break
        case "Escape":
          if (state === "working") endSession()
          else if (state === "workComplete" || state === "breakComplete") returnToIdle()
          break
      }
    }
    window.addEventListener("keydown", handleKey)
    return () => window.removeEventListener("keydown", handleKey)
  }, [state, startWork, resumeWork, returnToIdle, takeBreak, endSession])

  // ── Derived display values ───────────────────────────────────────────────────

  const formatTime = (ms: number) => {
    const total = Math.floor(ms / 1000)
    const m = Math.floor(total / 60)
    const s = total % 60
    return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`
  }

  const getCurrentTime = () => {
    void timerTick // consumed so the closure refreshes every tick
    if (state === "working") {
      const totalElapsed = workElapsedRef.current + (Date.now() - startTimeRef.current)
      return formatTime(Math.max(CONFIG.WORK_DURATION - totalElapsed, 0))
    }
    if (state === "break") {
      return formatTime(Math.max(CONFIG.WORK_DURATION - workElapsedRef.current, 0))
    }
    return "25:00"
  }

  const getProgress = () => {
    void timerTick
    if (state === "working") {
      const totalElapsed = workElapsedRef.current + (Date.now() - startTimeRef.current)
      return Math.min((totalElapsed / CONFIG.WORK_DURATION) * 100, 100)
    }
    if (state === "break") {
      return Math.min((workElapsedRef.current / CONFIG.WORK_DURATION) * 100, 100)
    }
    return 0
  }

  const changeTheme = (theme: ThemeKey) => {
    if (THEMES[theme]) {
      setCurrentTheme(theme)
      localStorage.setItem(SESSION_KEYS.theme, theme)
    }
  }

  // ── Theme + shared styles ────────────────────────────────────────────────────

  const theme = THEMES[currentTheme] || THEMES.CORE

  const btnStyle = {
    borderRadius: 0,
    backgroundColor: theme.stars,
    color: theme.background,
    borderColor: theme.stars,
  } as const

  const tooltipStyle = (mx: number, my: number) =>
    ({
      left: `${mx}px`,
      top: `${my - 30}px`,
      transform: "translate(-50%, 0)",
      fontSize: "9px",
      backgroundColor: theme.stars,
      color: theme.background,
    }) as const

  const showMainButton = state === "idle" || state === "workComplete" || state === "breakComplete"

  const mainButtonLabel =
    state === "idle" ? "LAUNCH" : state === "workComplete" ? "RETURN TO ORBIT" : "RETURN TO WARP"

  const mainButtonAction = () => {
    if (state === "idle") startWork()
    else if (state === "workComplete") returnToIdle()
    else if (state === "breakComplete") resumeWork()
  }

  // ── Render ───────────────────────────────────────────────────────────────────

  return (
    <div
      role="main"
      aria-label="Warpomodoro timer"
      className="relative w-screen h-screen overflow-hidden"
      style={{ backgroundColor: theme.background }}
    >
      <canvas ref={canvasRef} className="absolute inset-0" style={{ display: "block" }} aria-hidden="true" />

      {/* Control panel – top right, only during working state */}
      {state === "working" && (
        <div className="absolute top-4 right-4 flex flex-col gap-2" role="toolbar" aria-label="Session controls">
          {/* CTRL toggle */}
          <div
            className="flex items-center gap-2 border px-2 py-1 group relative"
            style={{ backgroundColor: theme.stars, borderColor: theme.stars }}
            onMouseMove={(e) => {
              const r = e.currentTarget.getBoundingClientRect()
              setMousePos({ x: e.clientX - r.left, y: e.clientY - r.top })
            }}
          >
            <span className="font-mono text-xs uppercase opacity-70" style={{ color: theme.background }}>
              CTRL
            </span>
            <button
              onClick={() => setControlsVisible((v) => !v)}
              aria-label={controlsVisible ? "Hide controls" : "Show controls"}
              aria-pressed={controlsVisible}
              className="w-5 h-2 border relative"
              style={{ backgroundColor: theme.background, borderColor: theme.background }}
            >
              <div
                className="absolute top-0 w-1.5 h-2 transition-all duration-200"
                style={{ backgroundColor: theme.stars, left: controlsVisible ? "10px" : "2px" }}
              />
            </button>
            <div
              className="absolute font-mono opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none whitespace-nowrap z-50 text-xs px-2 py-1"
              style={tooltipStyle(mousePos.x, mousePos.y)}
              aria-hidden="true"
            >
              SHOW/HIDE CONTROL
            </div>
          </div>

          {/* PROG toggle – hidden in cruise mode */}
          {!cruiseMode && (
            <div
              className="flex items-center gap-2 border px-2 py-1 group relative"
              style={{ backgroundColor: theme.stars, borderColor: theme.stars }}
              onMouseMove={(e) => {
                const r = e.currentTarget.getBoundingClientRect()
                setMousePos({ x: e.clientX - r.left, y: e.clientY - r.top })
              }}
            >
              <span className="font-mono text-xs uppercase opacity-70" style={{ color: theme.background }}>
                PROG
              </span>
              <button
                onClick={() => setShowProgress((v) => !v)}
                aria-label={showProgress ? "Hide progress bar" : "Show progress bar"}
                aria-pressed={showProgress}
                className="w-5 h-2 border relative"
                style={{ backgroundColor: theme.background, borderColor: theme.background }}
              >
                <div
                  className="absolute top-0 w-1.5 h-2 transition-all duration-200"
                  style={{ backgroundColor: theme.stars, left: showProgress ? "10px" : "2px" }}
                />
              </button>
              <div
                className="absolute font-mono opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none whitespace-nowrap z-50 text-xs px-2 py-1"
                style={tooltipStyle(mousePos.x, mousePos.y)}
                aria-hidden="true"
              >
                SHOW/HIDE PROGRESS BAR
              </div>
            </div>
          )}
        </div>
      )}

      {/* Centre overlay */}
      <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">

        {/* Idle screen */}
        {state === "idle" && (
          <div className="text-center mb-8 px-6">
            <h1
              className="text-3xl font-bold mb-3 tracking-wider"
              style={{ color: theme.stars, fontFamily: rajdhani.style.fontFamily }}
            >
              WARPOMODORO
            </h1>
            <p className="text-xs font-mono opacity-70 max-w-md leading-relaxed uppercase mb-6" style={{ color: theme.stars }}>
              A 25-MINUTE WARP THROUGH TIME. NO COUNTDOWN. JUST MOTION.
            </p>

            {/* Theme selector */}
            <div className="mb-6">
              <h2 className="text-xs font-mono uppercase mb-3 opacity-70" style={{ color: theme.stars }}>
                FIELDS
              </h2>
              <div className="flex gap-2 justify-center flex-wrap" role="radiogroup" aria-label="Visual theme">
                {Object.entries(THEMES).map(([key, themeData]) => (
                  <button
                    key={key}
                    onClick={() => changeTheme(key as ThemeKey)}
                    role="radio"
                    aria-checked={currentTheme === key}
                    className="pointer-events-auto px-3 py-1 font-mono text-xs uppercase tracking-wide transition-colors duration-200"
                    style={{
                      backgroundColor: currentTheme === key ? theme.stars : "transparent",
                      color: currentTheme === key ? theme.background : theme.stars,
                      border: `1px solid ${theme.stars}`,
                    }}
                  >
                    {themeData.name}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Work complete message */}
        {state === "workComplete" && (
          <div className="text-2xl font-mono mb-8 uppercase" style={{ color: theme.stars }}>
            EXIT COMPLETE.
          </div>
        )}

        {/* Working – status indicator */}
        {state === "working" && showControls && controlsVisible && (
          <div className="flex flex-col items-center gap-4">
            <div
              className="font-mono text-sm uppercase mb-4 animate-pulse"
              style={{ color: theme.stars, opacity: 0.8 }}
              aria-live="polite"
              aria-label={cruiseMode ? "Cruise mode engaged" : "Work session active"}
            >
              {cruiseMode ? "CRUISE ENGAGED" : "TUNNEL ACTIVE"}
            </div>
            {cruiseMode && (
              <button
                onClick={endSession}
                className="pointer-events-auto border px-4 py-2 font-mono text-xs uppercase tracking-wide transition-colors duration-200"
                style={btnStyle}
              >
                DISENGAGE CRUISE
              </button>
            )}
          </div>
        )}

        {/* Main CTA button */}
        {showMainButton && (
          <div className="flex flex-col items-center gap-4">
            <button
              onClick={mainButtonAction}
              onMouseMove={(e) => {
                const r = e.currentTarget.getBoundingClientRect()
                setMousePos({ x: e.clientX - r.left, y: e.clientY - r.top })
              }}
              className="pointer-events-auto border px-5 py-2 font-mono text-sm uppercase tracking-wide transition-colors duration-200 relative group"
              style={btnStyle}
              aria-label={mainButtonLabel}
            >
              {mainButtonLabel}

              {state === "idle" && (
                <div
                  className="absolute font-mono opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none whitespace-nowrap z-50 text-xs px-2 py-1"
                  style={{ ...tooltipStyle(mousePos.x, mousePos.y), fontSize: "10px" }}
                  aria-hidden="true"
                >
                  BEGIN A 25-MINUTE SESSION
                </div>
              )}
            </button>

            {/* Idle extras */}
            {state === "idle" && (
              <div className="flex flex-col items-center gap-4">
                {/* Cruise mode */}
                <div className="flex items-center gap-2 pointer-events-auto group relative">
                  <input
                    type="checkbox"
                    id="cruiseMode"
                    checked={cruiseMode}
                    onChange={(e) => setCruiseMode(e.target.checked)}
                    className="w-4 h-4"
                    style={{
                      appearance: "none",
                      WebkitAppearance: "none",
                      position: "relative",
                      cursor: "pointer",
                      backgroundColor: cruiseMode ? theme.stars : theme.background,
                      border: `1px solid ${theme.stars}`,
                      borderRadius: "2px",
                    }}
                  />
                  <label
                    htmlFor="cruiseMode"
                    className="font-mono text-xs uppercase tracking-wide cursor-pointer"
                    style={{ color: theme.stars }}
                    onMouseMove={(e) => {
                      const r = e.currentTarget.getBoundingClientRect()
                      setMousePos({ x: e.clientX - r.left, y: e.clientY - r.top })
                    }}
                  >
                    CRUISE MODE
                  </label>
                  <div
                    className="absolute font-mono opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none whitespace-nowrap z-50 text-xs px-2 py-1"
                    style={tooltipStyle(mousePos.x, mousePos.y)}
                    aria-hidden="true"
                  >
                    DISENGAGE THE TIMER AND CRUISE
                  </div>
                </div>

                {/* Ambient sound toggle */}
                <div className="flex items-center gap-2 pointer-events-auto">
                  <button
                    onClick={toggleAmbient}
                    aria-pressed={ambientEnabled}
                    aria-label={ambientEnabled ? "Disable ambient sound" : "Enable ambient sound"}
                    className="font-mono text-xs uppercase tracking-wide opacity-70 hover:opacity-100 transition-opacity duration-200"
                    style={{ color: theme.stars }}
                  >
                    SND {ambientEnabled ? "ON" : "OFF"}
                  </button>
                </div>

                {/* About */}
                <div className="pointer-events-auto group relative">
                  <button
                    className="font-mono text-xs uppercase tracking-wide opacity-70 hover:opacity-100 transition-opacity duration-200"
                    style={{ color: theme.stars }}
                    onMouseMove={(e) => {
                      const r = e.currentTarget.getBoundingClientRect()
                      setMousePos({ x: e.clientX - r.left, y: e.clientY - r.top })
                    }}
                  >
                    ABOUT
                  </button>
                  <div
                    className="absolute font-mono opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none whitespace-pre-line z-50 text-xs px-4 py-3 max-w-md min-w-[250px]"
                    style={{
                      left: `${mousePos.x}px`,
                      top: `${mousePos.y - 30}px`,
                      transform: "translate(-50%, 0)",
                      fontSize: "10px",
                      backgroundColor: theme.stars,
                      color: theme.background,
                      lineHeight: "1.5",
                    }}
                    role="tooltip"
                  >
                    {`Warpomodoro started as a weekend side project. I had the idea, and AI helped me build it.\n\nI've always loved sci-fi — the quiet before a hyperspace jump, the hum of old tech. I wanted a timer that felt like that. Not numbers. Just motion.\n\nIt runs for 25 minutes. The stars drift, then speed up. When it ends, everything snaps back like dropping out of warp.\n\nThere's sound, themes, and even an optional progress bar if you need it. But mostly, it's just a focus tool that doesn't feel like a timer.`}
                  </div>
                </div>

                {/* Keyboard hint */}
                <p className="font-mono text-xs opacity-30 uppercase" style={{ color: theme.stars }}>
                  SPACE · LAUNCH &nbsp; B · BREAK &nbsp; ESC · END
                </p>
              </div>
            )}
          </div>
        )}

        {/* Session controls during work */}
        {showControls && state === "working" && controlsVisible && !cruiseMode && (
          <div className="flex gap-4 pointer-events-auto mt-4">
            <button
              onClick={takeBreak}
              onMouseMove={(e) => {
                const r = e.currentTarget.getBoundingClientRect()
                setMousePos({ x: e.clientX - r.left, y: e.clientY - r.top })
              }}
              className="border px-4 py-2 font-mono text-xs uppercase tracking-wide transition-colors duration-200 relative group"
              style={btnStyle}
              aria-label="Take a short break"
            >
              SURFACE
              <div
                className="absolute font-mono opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none whitespace-nowrap z-50 text-xs px-2 py-1"
                style={tooltipStyle(mousePos.x, mousePos.y)}
                aria-hidden="true"
              >
                TAKE A SHORT BREAK. YOUR SESSION STAYS ACTIVE
              </div>
            </button>
            <button
              onClick={endSession}
              onMouseMove={(e) => {
                const r = e.currentTarget.getBoundingClientRect()
                setMousePos({ x: e.clientX - r.left, y: e.clientY - r.top })
              }}
              className="border px-4 py-2 font-mono text-xs uppercase tracking-wide transition-colors duration-200 relative group"
              style={btnStyle}
              aria-label="End session early"
            >
              DISENGAGE
              <div
                className="absolute font-mono opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none whitespace-nowrap z-50 text-xs px-2 py-1"
                style={tooltipStyle(mousePos.x, mousePos.y)}
                aria-hidden="true"
              >
                END YOUR SESSION EARLY
              </div>
            </button>
          </div>
        )}

        {/* Resume button during break */}
        {state === "break" && (
          <button
            onClick={resumeWork}
            className="pointer-events-auto border px-6 py-3 font-mono text-sm uppercase tracking-wide transition-colors duration-200 mt-4"
            style={btnStyle}
            aria-label="Resume work session"
          >
            RESUME SESSION
          </button>
        )}

        {/* Session counter */}
        {state === "idle" && completedSessions > 0 && (
          <div
            className="absolute bottom-8 font-mono text-xs opacity-50 uppercase"
            style={{ color: theme.stars }}
            aria-label={`${completedSessions} completed session${completedSessions !== 1 ? "s" : ""}`}
          >
            {completedSessions} TUNNEL{completedSessions !== 1 ? "S" : ""} EXITED
          </div>
        )}
      </div>

      {/* Progress bar */}
      {!cruiseMode && showProgress && (state === "working" || state === "break") && (
        <div className="absolute bottom-0 left-0 right-0" role="progressbar" aria-valuenow={Math.round(getProgress())} aria-valuemin={0} aria-valuemax={100} aria-label="Session progress">
          <div className="absolute -top-8 right-2 font-mono text-sm opacity-80" style={{ color: theme.stars }}>
            {getCurrentTime()}
          </div>
          <div className="h-2 bg-black bg-opacity-50">
            <div
              className="h-full transition-all duration-100"
              style={{ width: `${getProgress()}%`, backgroundColor: theme.stars }}
            />
          </div>
        </div>
      )}
    </div>
  )
}
