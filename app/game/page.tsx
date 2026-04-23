"use client";

import React, { useEffect, useRef, useState, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

// --- Types ---
interface Ball { x: number; y: number; dx: number; dy: number; radius: number; }
interface Paddle { x: number; width: number; height: number; }
interface Brick { x: number; y: number; status: number; color: string; }
interface Particle { x: number; y: number; vx: number; vy: number; life: number; color: string; }

const BRICK_ROWS = 5;
const BRICK_COLS = 8;
const BRICK_WIDTH = 50;
const BRICK_HEIGHT = 20;
const BRICK_PADDING = 8;
const BRICK_OFFSET_TOP = 30;
const BRICK_OFFSET_LEFT = 15;
const CANVAS_WIDTH = 480;
const CANVAS_HEIGHT = 400;

// Google Apps Script Web App URL (.env.local에서 관리)
const SCRIPT_URL = process.env.NEXT_PUBLIC_APPS_SCRIPT_URL || "";

function GameContent() {
  const searchParams = useSearchParams();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [score, setScore] = useState(0);
  const [gameState, setGameState] = useState<"IDLE" | "PLAYING" | "GAMEOVER" | "WIN">("IDLE");
  const [currentPlayer, setCurrentPlayer] = useState("");
  const [leaderboard, setLeaderboard] = useState<{name: string, time: number, timeStr: string}[]>([]);
  const [countdown, setCountdown] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [gameTime, setGameTime] = useState(0);
  const [lives, setLives] = useState(3);
  
  const ballsRef = useRef<Ball[]>([]);
  const paddleRef = useRef<Paddle>({ x: 0, width: 75, height: 10 });
  const bricksRef = useRef<Brick[][]>([]);
  const particlesRef = useRef<Particle[]>([]);
  const requestRef = useRef<number>(0);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const bgMusicRef = useRef<HTMLAudioElement | null>(null);
  const bricksBrokenRef = useRef(0);

  const gameStateRef = useRef(gameState);
  const isPausedRef = useRef(isPaused);
  const countdownRef = useRef(countdown);
  const livesRef = useRef(lives);
  
  useEffect(() => { gameStateRef.current = gameState; }, [gameState]);
  useEffect(() => { isPausedRef.current = isPaused; }, [isPaused]);
  useEffect(() => { countdownRef.current = countdown; }, [countdown]);
  useEffect(() => { livesRef.current = lives; }, [lives]);

  const rightPressed = useRef(false);
  const leftPressed = useRef(false);

  // 글로벌 리더보드 불러오기 (캐시 방지 및 정밀 정렬)
  const fetchGlobalLeaderboard = async () => {
    if (!SCRIPT_URL) return;
    try {
      // 캐시 방지를 위해 timestamp 추가
      const res = await fetch(`${SCRIPT_URL}?t=${Date.now()}`);
      const data = await res.json();
      
      if (Array.isArray(data)) {
        const sorted = data
          .filter((item: any) => item.name && item.timeStr)
          .sort((a: any, b: any) => (a.timeValue || 999999) - (b.timeValue || 999999))
          .slice(0, 3)
          .map((item: any) => ({
            name: String(item.name),
            time: item.timeValue,
            timeStr: String(item.timeStr)
          }));
        setLeaderboard(sorted);
      }
    } catch (e) {
      console.error("Failed to fetch leaderboard", e);
    }
  };

  useEffect(() => {
    const name = searchParams.get("name") || "Pilot";
    setCurrentPlayer(name);
    initGame();
    fetchGlobalLeaderboard();
    
    const loop = () => {
      update();
      const ctx = canvasRef.current?.getContext("2d");
      if (ctx) draw(ctx);
      requestRef.current = requestAnimationFrame(loop);
    };
    requestRef.current = requestAnimationFrame(loop);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Right" || e.key === "ArrowRight") rightPressed.current = true;
      if (e.key === "Left" || e.key === "ArrowLeft") leftPressed.current = true;
      if (e.key === " " && (gameStateRef.current === "GAMEOVER" || gameStateRef.current === "WIN")) startGame(name);
      if (e.key === "F5") { e.preventDefault(); window.location.href = "/"; }
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key === "Right" || e.key === "ArrowRight") rightPressed.current = false;
      if (e.key === "Left" || e.key === "ArrowLeft") leftPressed.current = false;
    };
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);

    const canvas = canvasRef.current;
    if (canvas) {
      const handleTouch = (e: TouchEvent) => {
        e.preventDefault();
        const rect = canvas.getBoundingClientRect();
        const touch = e.touches[0];
        const relativeX = touch.clientX - rect.left;
        const scaleX = CANVAS_WIDTH / rect.width;
        let newX = relativeX * scaleX - paddleRef.current.width / 2;
        if (newX < 0) newX = 0;
        if (newX > CANVAS_WIDTH - paddleRef.current.width) newX = CANVAS_WIDTH - paddleRef.current.width;
        paddleRef.current.x = newX;
      };
      canvas.addEventListener("touchstart", handleTouch, { passive: false });
      canvas.addEventListener("touchmove", handleTouch, { passive: false });
    }

    if (searchParams.get("name")) startGame(name);

    return () => {
      cancelAnimationFrame(requestRef.current);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
      if (timerRef.current) clearInterval(timerRef.current);
      if (bgMusicRef.current) bgMusicRef.current.pause();
    };
  }, []);

  const initAudio = () => { if (!audioCtxRef.current) audioCtxRef.current = new (window.AudioContext || (window as any).webkitAudioContext)(); };

  const playSound = (type: "bounce" | "break" | "fail" | "win") => {
    if (!audioCtxRef.current) return;
    const osc = audioCtxRef.current.createOscillator();
    const gain = audioCtxRef.current.createGain();
    osc.connect(gain); gain.connect(audioCtxRef.current.destination);
    if (type === "bounce") {
      osc.type = "sine"; osc.frequency.setValueAtTime(440, audioCtxRef.current.currentTime);
      gain.gain.setValueAtTime(0.1, audioCtxRef.current.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, audioCtxRef.current.currentTime + 0.1);
      osc.start(); osc.stop(audioCtxRef.current.currentTime + 0.1);
    } else if (type === "break") {
      osc.type = "square"; osc.frequency.setValueAtTime(600, audioCtxRef.current.currentTime);
      osc.frequency.exponentialRampToValueAtTime(100, audioCtxRef.current.currentTime + 0.1);
      gain.gain.setValueAtTime(0.15, audioCtxRef.current.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, audioCtxRef.current.currentTime + 0.1);
      osc.start(); osc.stop(audioCtxRef.current.currentTime + 0.1);
    } else if (type === "fail") {
      osc.type = "sawtooth"; osc.frequency.setValueAtTime(220, audioCtxRef.current.currentTime);
      gain.gain.setValueAtTime(0.2, audioCtxRef.current.currentTime);
      osc.start(); osc.stop(audioCtxRef.current.currentTime + 0.5);
    } else if (type === "win") {
      osc.type = "triangle"; osc.frequency.setValueAtTime(523.25, audioCtxRef.current.currentTime);
      osc.start(); osc.stop(audioCtxRef.current.currentTime + 0.4);
    }
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const initGame = () => {
    ballsRef.current = [{ x: CANVAS_WIDTH / 2, y: CANVAS_HEIGHT - 60, dx: 3, dy: -3, radius: 6 }];
    paddleRef.current = { x: (CANVAS_WIDTH - 75) / 2, width: 75, height: 10 };
    particlesRef.current = [];
    const bricks: Brick[][] = [];
    const colors = ["#ffb347", "#fdfd96", "#779ecb", "#77dd77", "#b39eb5"];
    for (let c = 0; c < BRICK_COLS; c++) {
      bricks[c] = [];
      for (let r = 0; r < BRICK_ROWS; r++) {
        const color = Math.random() < 0.3 ? "#ff6b6b" : colors[Math.floor(Math.random() * colors.length)];
        bricks[c][r] = { x: 0, y: 0, status: 1, color };
      }
    }
    bricksRef.current = bricks;
    setScore(0); setGameTime(0); setLives(3); bricksBrokenRef.current = 0;
  };

  const resetBall = () => {
    ballsRef.current = [{ x: CANVAS_WIDTH / 2, y: CANVAS_HEIGHT - 60, dx: 3, dy: -3, radius: 6 }];
    paddleRef.current = { x: (CANVAS_WIDTH - 75) / 2, width: 75, height: 10 };
    setCountdown(0);
  };

  const createParticles = (x: number, y: number, color: string) => {
    for (let i = 0; i < 8; i++) {
      particlesRef.current.push({ x, y, vx: (Math.random() - 0.5) * 6, vy: (Math.random() - 0.5) * 6, life: 1.0, color });
    }
  };

  const createFireworks = () => {
    const x = Math.random() * CANVAS_WIDTH;
    const y = Math.random() * CANVAS_HEIGHT * 0.5;
    const colors = ["#ff00de", "#00f2ff", "#ffff00", "#39ff14", "#ffffff", "#ff6b6b"];
    const color = colors[Math.floor(Math.random() * colors.length)];
    for (let i = 0; i < 50; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = Math.random() * 5 + 2;
      particlesRef.current.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: 1.5, color });
    }
  };

  const draw = (ctx: CanvasRenderingContext2D) => {
    ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    particlesRef.current.forEach((p) => {
      ctx.globalAlpha = p.life; ctx.beginPath(); ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2);
      ctx.fillStyle = p.color; ctx.shadowBlur = 10; ctx.shadowColor = p.color;
      ctx.fill(); ctx.closePath(); ctx.shadowBlur = 0; ctx.globalAlpha = 1.0;
    });
    for (let c = 0; c < BRICK_COLS; c++) {
      for (let r = 0; r < BRICK_ROWS; r++) {
        const b = bricksRef.current[c][r];
        if (b.status === 1) {
          const brickX = c * (BRICK_WIDTH + BRICK_PADDING) + BRICK_OFFSET_LEFT;
          const brickY = r * (BRICK_HEIGHT + BRICK_PADDING) + BRICK_OFFSET_TOP;
          b.x = brickX; b.y = brickY;
          ctx.beginPath(); ctx.roundRect(brickX, brickY, BRICK_WIDTH, BRICK_HEIGHT, 4);
          ctx.fillStyle = b.color; ctx.shadowBlur = 10; ctx.shadowColor = b.color; ctx.fill();
          ctx.closePath(); ctx.shadowBlur = 0; ctx.strokeStyle = "rgba(255,255,255,0.3)"; ctx.stroke();
        }
      }
    }
    ballsRef.current.forEach(ball => {
      ctx.beginPath(); ctx.arc(ball.x, ball.y, ball.radius, 0, Math.PI * 2);
      ctx.fillStyle = "#fff"; ctx.shadowBlur = 15; ctx.shadowColor = "#00f2ff"; ctx.fill();
      ctx.closePath(); ctx.shadowBlur = 0;
    });
    const paddle = paddleRef.current;
    ctx.beginPath(); ctx.roundRect(paddle.x, CANVAS_HEIGHT - paddle.height - 10, paddle.width, paddle.height, 5);
    const grad = ctx.createLinearGradient(paddle.x, 0, paddle.x + paddle.width, 0);
    grad.addColorStop(0, "#00f2ff"); grad.addColorStop(1, "#bc13fe");
    ctx.fillStyle = grad; ctx.fill(); ctx.closePath();
  };

  const update = () => {
    const currentGameState = gameStateRef.current;
    if (currentGameState === "WIN" && Math.random() > 0.9) createFireworks();
    if (currentGameState !== "PLAYING" || isPausedRef.current) {
      if (currentGameState === "WIN") {
        particlesRef.current.forEach((p) => { p.x += p.vx; p.y += p.vy; p.life -= 0.01; });
        particlesRef.current = particlesRef.current.filter(p => p.life > 0);
      }
      return;
    }
    const paddle = paddleRef.current;
    particlesRef.current.forEach((p) => { p.x += p.vx; p.y += p.vy; p.life -= 0.02; });
    particlesRef.current = particlesRef.current.filter(p => p.life > 0);

    const paddleSpeed = 8;
    if (rightPressed.current && paddle.x < CANVAS_WIDTH - paddle.width) { paddle.x += paddleSpeed; }
    else if (leftPressed.current && paddle.x > 0) { paddle.x -= paddleSpeed; }

    if (countdownRef.current > 0) return;

    const survivingBalls: Ball[] = [];
    ballsRef.current.forEach((ball) => {
      ball.x += ball.dx; ball.y += ball.dy;
      if (ball.x + ball.dx > CANVAS_WIDTH - ball.radius || ball.x + ball.dx < ball.radius) { ball.dx = -ball.dx; playSound("bounce"); }
      if (ball.y + ball.dy < ball.radius) { ball.dy = -ball.dy; playSound("bounce"); }
      else if (ball.y + ball.dy > CANVAS_HEIGHT - ball.radius - 10) {
        if (ball.x > paddle.x && ball.x < paddle.x + paddle.width) {
          let hitPos = (ball.x - (paddle.x + paddle.width / 2)) / (paddle.width / 2);
          ball.dx = hitPos * 5; ball.dy = -ball.dy; playSound("bounce");
        }
      }
      if (ball.y + ball.dy < CANVAS_HEIGHT + 20) { ball.dx *= 1.0001; ball.dy *= 1.0001; survivingBalls.push(ball); }
    });
    
    if (survivingBalls.length === 0 && ballsRef.current.length > 0) { 
      const currentLives = livesRef.current;
      if (currentLives > 1) { setLives(currentLives - 1); playSound("fail"); resetBall(); return; } 
      else { 
        setLives(0); setGameState("GAMEOVER"); playSound("fail"); 
        if (bgMusicRef.current) bgMusicRef.current.pause();
        if (timerRef.current) clearInterval(timerRef.current); timerRef.current = null; 
      }
    }
    ballsRef.current = survivingBalls;
    
    ballsRef.current.forEach(ball => {
      for (let c = 0; c < BRICK_COLS; c++) {
        for (let r = 0; r < BRICK_ROWS; r++) {
          const b = bricksRef.current[c][r];
          if (b.status === 1) {
            if (ball.x + ball.radius > b.x && ball.x - ball.radius < b.x + BRICK_WIDTH && ball.y + ball.radius > b.y && ball.y - ball.radius < b.y + BRICK_HEIGHT) {
              ball.dy = -ball.dy; b.status = 0; setScore(s => s + 10); playSound("break");
              if (b.color === "#ff6b6b") bricksBrokenRef.current += 1;
              createParticles(b.x + BRICK_WIDTH / 2, b.y + BRICK_HEIGHT / 2, b.color);
              if (bricksBrokenRef.current >= 3 || bricksRef.current.every(col => col.every(br => br.status === 0))) {
                setGameState("WIN"); playSound("win"); 
                if (bgMusicRef.current) bgMusicRef.current.pause();
                if (timerRef.current) clearInterval(timerRef.current); timerRef.current = null;
              }
            }
          }
        }
      }
    });
  };

  const saveToSheets = async (finalTime: string) => {
    // 낙관적 UI 업데이트: 현재 불러온 리더보드에 본인 기록을 즉시 반영
    const myRecord = { 
      name: currentPlayer, 
      time: gameTime, 
      timeStr: finalTime 
    };
    
    setLeaderboard(prev => {
      const updated = [...prev, myRecord]
        .sort((a, b) => a.time - b.time)
        .slice(0, 3);
      return updated;
    });

    if (!SCRIPT_URL) return;
    try {
      await fetch(SCRIPT_URL, {
        method: "POST",
        mode: "no-cors",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          timstamp: new Date().toLocaleString(),
          name: currentPlayer,
          finishtime: finalTime
        })
      });
      console.log("Data sent to Sheets");
      // 서버 데이터와 최종 동기화를 위해 약간 뒤에 다시 한번 불러옴
      setTimeout(fetchGlobalLeaderboard, 3000);
    } catch (e) {
      console.error("Error saving to Sheets", e);
    }
  };

  useEffect(() => { 
    if (gameState === "WIN") {
      saveToSheets(formatTime(gameTime));
    }
  }, [gameState]);

  const startGame = (name: string) => {
    initAudio(); initGame(); setCurrentPlayer(name); setGameState("PLAYING"); setCountdown(3); setIsPaused(false);
    if (timerRef.current) clearInterval(timerRef.current);
    
    if (bgMusicRef.current) { bgMusicRef.current.pause(); bgMusicRef.current.currentTime = 0; }
    const music = new Audio("/Hyper_Speed_Run.mp3");
    music.loop = true; music.volume = 0.2;
    music.play().catch(e => {});
    bgMusicRef.current = music;

    let count = 3;
    const countTimer = setInterval(() => {
      count--; setCountdown(count);
      if (count <= 0) {
        clearInterval(countTimer);
        timerRef.current = setInterval(() => { 
          if (gameStateRef.current === "PLAYING" && !isPausedRef.current) {
            setGameTime(prev => prev + 1); 
          }
        }, 1000);
      }
    }, 1000);
  };

  const togglePause = () => {
    if (gameStateRef.current === "PLAYING" && countdownRef.current === 0) {
      const newPaused = !isPaused; setIsPaused(newPaused);
      if (newPaused) { 
        if (timerRef.current) clearInterval(timerRef.current); timerRef.current = null; 
        if (bgMusicRef.current) bgMusicRef.current.pause();
      }
      else { 
        timerRef.current = setInterval(() => { 
          if (gameStateRef.current === "PLAYING" && !isPausedRef.current) {
            setGameTime(prev => prev + 1); 
          }
        }, 1000);        if (bgMusicRef.current) bgMusicRef.current.play().catch(e => {});
      }
    }
  };

  return (
    <div className="glass-panel p-8 relative z-10 flex flex-col items-center">
      <div className="flex justify-between items-center w-full mb-4">
        <Link href="/" className="text-xs font-bold text-white/40 hover:text-white transition-colors flex items-center gap-1">&larr; MAIN</Link>
        <h1 className="text-3xl font-black tracking-tighter text-transparent bg-clip-text bg-gradient-to-r from-[#00f2ff] to-[#bc13fe]">INU 벽돌깨기</h1>
        <div className="flex gap-2">
          <button onClick={togglePause} disabled={gameState !== "PLAYING" || countdown > 0} className="p-2 bg-white/5 hover:bg-white/10 rounded-lg transition-colors">
            {isPaused ? <svg width="16" height="16" fill="white" viewBox="0 0 16 16"><path d="M11.5 3.5a.5.5 0 0 1 .5.5v8a.5.5 0 0 1-1 0V4a.5.5 0 0 1 .5-.5zm-7 0a.5.5 0 0 1 .5.5v8a.5.5 0 0 1-1 0V4a.5.5 0 0 1 .5-.5z"/></svg>
                      : <svg width="16" height="16" fill="white" viewBox="0 0 16 16"><path d="M5.5 3.5A.5.5 0 0 1 6 4v8a.5.5 0 0 1-1 0V4a.5.5 0 0 1 .5-.5z"/></svg>}
          </button>
          <button onClick={() => startGame(currentPlayer)} className="p-2 bg-white/5 hover:bg-white/10 rounded-lg transition-colors"><svg width="16" height="16" fill="white" viewBox="0 0 16 16"><path fillRule="evenodd" d="M8 3a5 5 0 1 0 4.546 2.914.5.5 0 0 1 .908-.417A6 6 0 1 1 8 2v1z"/><path d="M8 4.466V.534a.25.25 0 0 1 .41-.192l2.36 1.966c.12.1.12.284 0 .384L8.41 4.658A.25.25 0 0 1 8 4.466z"/></svg></button>
          <button onClick={() => window.location.href = "/"} className="p-2 bg-red-500/10 hover:bg-red-500/20 rounded-lg transition-colors"><svg width="16" height="16" fill="#ef4444" viewBox="0 0 16 16"><path fillRule="evenodd" d="M10 12.5a.5.5 0 0 1-.5.5h-8a.5.5 0 0 1-.5-.5v-9a.5.5 0 0 1 .5-.5h8a.5.5 0 0 1 .5.5v2a.5.5 0 0 0 1 0v-2A1.5 1.5 0 0 0 9.5 2h-8A1.5 1.5 0 0 0 0 3.5v9A1.5 1.5 0 0 0 1.5 14h8a1.5 1.5 0 0 0 1.5-1.5v-2a.5.5 0 0 0-1 0v2z"/><path fillRule="evenodd" d="M15.854 8.354a.5.5 0 0 0 0-.708l-3-3a.5.5 0 0 0-.708.708L14.293 7.5H5.5a.5.5 0 0 0 0 1h8.793l-2.147 2.146a.5.5 0 0 0 0 1h8.793l-2.147 2.146a.5.5 0 0 0 .708.708l3-3z"/></svg></button>
        </div>
      </div>
      <div className="flex justify-between w-full px-2 mb-2 text-xs font-bold uppercase opacity-80">
        <div className="flex gap-4">
          <div><span className="text-[#00f2ff]">Pilot:</span> <span className="text-white">{currentPlayer}</span></div>
          <div><span className="text-[#00f2ff]">Time:</span> <span className="text-white font-mono">{formatTime(gameTime)}</span></div>
        </div>
        <div className="flex gap-4">
          <div><span className="text-[#ff00de]">Lives:</span> <span className="text-white">{"❤️".repeat(lives)}</span></div>
          <div><span className="text-[#00f2ff]">Score:</span> <span className="text-white">{score}</span></div>
        </div>
      </div>
      <div className="relative overflow-hidden rounded-lg border border-white/10 bg-black/40 shadow-2xl">
        <canvas ref={canvasRef} width={CANVAS_WIDTH} height={CANVAS_HEIGHT} className="block" />
        {gameState === "GAMEOVER" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-red-950/60 backdrop-blur-md">
            <img src="/inu.png" alt="" className="w-32 h-32 mb-4 opacity-40 grayscale object-contain" />
            <h2 className="text-5xl font-black text-red-500 mb-6">GAME OVER</h2>
            <button onClick={() => startGame(currentPlayer)} className="px-10 py-3 bg-white text-black rounded-full font-bold shadow-xl">RETRY</button>
          </div>
        )}
        {gameState === "WIN" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-cyan-950/60 backdrop-blur-md">
            <img src="/inu.png" alt="" className="w-40 h-40 mb-4 animate-bounce object-contain" />
            <h2 className="text-5xl font-black text-[#00f2ff] mb-2 animate-pulse">MISSION CLEAR</h2>
            <p className="text-white text-xl font-bold mb-6">COMPLETED IN {formatTime(gameTime)}</p>
            <button onClick={() => startGame(currentPlayer)} className="px-10 py-3 bg-white text-black rounded-full font-bold shadow-xl">PLAY AGAIN</button>
          </div>
        )}
        {isPaused && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/60 backdrop-blur-md">
            <h2 className="text-5xl font-black text-white mb-6">PAUSED</h2>
            <button onClick={togglePause} className="px-10 py-3 bg-[#00f2ff] text-black rounded-full font-bold shadow-xl">RESUME</button>
          </div>
        )}
        {countdown > 0 && gameState === "PLAYING" && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/10 backdrop-blur-[1px]">
            <span className="text-8xl font-black text-white animate-ping drop-shadow-[0_0_20px_rgba(0,242,255,0.8)]">{countdown}</span>
          </div>
        )}
      </div>
      {gameState === "WIN" && (
        <div className="mt-8 w-full max-w-sm glass-panel p-4 border-white/5 animate-in fade-in slide-in-from-bottom-4 duration-1000">
          <h3 className="text-center text-[10px] font-black tracking-[0.3em] text-[#00f2ff] mb-4 uppercase">Global Top 3 Pilots (Fastest Time)</h3>
          <div className="space-y-2">
            <div className="flex justify-between items-center text-[10px] text-white/30 border-b border-white/5 pb-1 mb-1 px-1">
              <span className="w-6">RANK</span>
              <span className="flex-1 text-left px-4">PILOT NAME</span>
              <span>TIME</span>
            </div>
            {leaderboard.map((entry, i) => (
              <div key={i} className="flex justify-between items-center text-xs font-bold border-b border-white/5 pb-1 px-1">
                <span className="text-white/40 w-6">#{i+1}</span>
                <span className="flex-1 text-left px-4 text-white/80">{entry.name}</span>
                <span className="text-[#bc13fe] font-mono">{entry.timeStr}</span>
              </div>
            ))}
            {leaderboard.length === 0 && <div className="text-center text-white/20 text-[10px] py-4">Loading global records...</div>}
          </div>
        </div>
      )}
    </div>
  );
}

export default function BrickBreaker() {
  const [stars, setStars] = useState<{ x: number, y: number, size: number, delay: number }[]>([]);
  useEffect(() => { setStars(Array.from({ length: 50 }).map(() => ({ x: Math.random() * 100, y: Math.random() * 100, size: Math.random() * 2 + 1, delay: Math.random() * 5 }))); }, []);
  return (
    <main className="relative flex flex-col items-center justify-center min-h-screen w-full select-none overflow-hidden bg-[#050510]">
      {stars.map((s, i) => ( <div key={i} className="star" style={{ left: `${s.x}%`, top: `${s.y}%`, width: `${s.size}px`, height: `${s.size}px`, animationDelay: `${s.delay}s` }} /> ))}
      <Suspense fallback={<div className="text-white">Loading Mission...</div>}><GameContent /></Suspense>
    </main>
  );
}
