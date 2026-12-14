import { useEffect, useRef, useState, useCallback } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/context/AuthContext";

const W = 800, H = 300;
const GROUND = H - 50;
const GR_Y = GROUND + 10;
const BASE_SPEED = 6;
const HI_KEY = "dino_hi_score";

type LeaderboardEntry = { id: string; player_name: string; score: number };

type Obstacle = {
  type: "cactus" | "ptero";
  pteroKind?: "low" | "mid" | "high";
  x: number; y: number; w: number; h: number;
  count?: number;
  fFrame?: number; fTimer?: number;
};

// Velocità progressiva: ogni 100 punti, +percentuale che decresce per fasce
const speedMultiplierFor = (score: number): number => {
  let mult = 1;
  const buckets = Math.floor(score / 100);
  for (let i = 1; i <= buckets; i++) {
    let pct: number;
    if (i <= 1) pct = 0.15;
    else if (i <= 2) pct = 0.13;
    else if (i <= 3) pct = 0.11;
    else if (i <= 4) pct = 0.09;
    else if (i <= 5) pct = 0.07;
    else if (i <= 10) pct = 0.06;
    else pct = 0.05;
    mult *= 1 + pct;
  }
  return mult;
};

type Dust = { x: number; y: number; vx: number; vy: number; life: number };

const DinoGame = ({ isMobile = false }: { isMobile?: boolean }) => {
  const { user, profile } = useAuth();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [gameState, setGameState] = useState<"idle" | "running" | "over">("idle");
  const [paused, setPaused] = useState(false);
  const [displayScore, setDisplayScore] = useState(0);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [showLoginPrompt, setShowLoginPrompt] = useState(false);
  const [pendingScore, setPendingScore] = useState(0);

  const userRef = useRef(user);
  const profileRef = useRef(profile);
  useEffect(() => { userRef.current = user; }, [user]);
  useEffect(() => { profileRef.current = profile; }, [profile]);

  const stateRef = useRef({
    state: "idle" as "idle" | "running" | "over" | "paused",
    prevState: "idle" as "idle" | "running" | "over" | "paused",
    dino: { x: 80, y: GROUND, vy: 0, grounded: true, ducking: false, frame: 0, fTimer: 0, w: 44, h: 47, duckW: 59, duckH: 30, jumpHold: 0, jumpHeld: false },
    score: 0, hiScore: 0, frame: 0, speed: BASE_SPEED,
    obstacles: [] as Obstacle[],
    clouds: [] as { x: number; y: number; w: number; speed: number }[],
    dustParticles: [] as Dust[],
    groundOffset: 0,
    obstacleTimer: 0, nextObstacle: 80,
    flashTimer: 0, flashOn: false,
  });

  const fetchLeaderboard = useCallback(async () => {
    const { data } = await supabase
      .from("leaderboard")
      .select("id, player_name, score")
      .order("score", { ascending: false })
      .limit(isMobile ? 3 : 10);
    if (data) setLeaderboard(data);
  }, [isMobile]);

  useEffect(() => {
    fetchLeaderboard();
    const channel = supabase
      .channel("leaderboard-realtime")
      .on("postgres_changes", { event: "*", schema: "public", table: "leaderboard" }, () => {
        fetchLeaderboard();
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [fetchLeaderboard]);

  const saveScore = async (score: number) => {
    const u = userRef.current;
    const p = profileRef.current;
    if (!u || !p) return;

    const { data: existing } = await supabase
      .from("leaderboard")
      .select("score")
      .eq("user_id", u.id)
      .maybeSingle();

    if (existing) {
      if (existing.score >= score) return;
      await supabase.from("leaderboard").update({ score, player_name: p.nickname }).eq("user_id", u.id);
    } else {
      await supabase.from("leaderboard").insert({ user_id: u.id, player_name: p.nickname, score });
    }
    await fetchLeaderboard();
  };

  const FG = "#333333";
  const BG = "hsl(0, 0%, 100%)";
  const ACCENT = "hsl(0, 85%, 50%)";
  const MUTED = "hsl(0, 0%, 75%)";

  // load hi-score from localStorage at mount
  useEffect(() => {
    const saved = parseInt(localStorage.getItem(HI_KEY) || "0", 10);
    if (!isNaN(saved)) stateRef.current.hiScore = saved;
  }, []);

  const scheduleObstacle = () => {
    const s = stateRef.current;
    // Distanza random proporzionale alla velocità
    const speedFactor = s.speed / BASE_SPEED;
    const distMin = 55 * speedFactor;
    const distMax = 130 * speedFactor;
    s.nextObstacle = Math.floor(distMin + Math.random() * (distMax - distMin));
    s.obstacleTimer = 0;
  };

  const spawnObstacle = () => {
    const s = stateRef.current;
    const score = Math.floor(s.score);

    // Spawn rate pterodattili (solo da 700+)
    let pteroRate = 0;
    if (score >= 700) {
      if (score < 1000) pteroRate = 0.15;
      else if (score < 1500) pteroRate = 0.25;
      else if (score < 2000) pteroRate = 0.35;
      else pteroRate = 0.45;
    }

    if (Math.random() < pteroRate) {
      // Pterodattilo: LOW 30% / MID 40% / HIGH 30%
      const r = Math.random();
      let kind: "low" | "mid" | "high";
      let py: number;
      if (r < 0.30) { kind = "low"; py = GROUND - 5; }
      else if (r < 0.70) { kind = "mid"; py = GROUND - 50; }
      else { kind = "high"; py = GROUND - 95; }
      s.obstacles.push({ type: "ptero", pteroKind: kind, x: W + 20, y: py, w: 46, h: 30, fFrame: 0, fTimer: 0 });
    } else {
      // Cactus: singolo 60% / doppio 28% / triplo 12%
      const cr = Math.random();
      const count = cr < 0.60 ? 1 : cr < 0.88 ? 2 : 3;
      // Altezza variabile 25-55px per gruppo
      const h = 25 + Math.floor(Math.random() * 31);
      const single = 17;
      const w = count * single + (count - 1) * 2;
      s.obstacles.push({ type: "cactus", x: W + 20, y: GROUND + s.dino.h - h, w, h, count });
    }
  };

  const resetGame = useCallback(() => {
    const s = stateRef.current;
    s.score = 0; s.frame = 0; s.speed = BASE_SPEED;
    s.obstacles = []; s.dustParticles = [];
    s.dino.y = GROUND; s.dino.vy = 0; s.dino.grounded = true;
    s.dino.ducking = false; s.dino.frame = 0; s.dino.fTimer = 0;
    s.dino.jumpHold = 0; s.dino.jumpHeld = false;
    s.groundOffset = 0;
    s.clouds = [];
    for (let i = 0; i < 3; i++) {
      s.clouds.push({ x: 200 + i * 280, y: 40 + Math.random() * 60, w: 60 + Math.random() * 40, speed: 1.2 });
    }
    scheduleObstacle();
  }, []);

  const jump = useCallback(() => {
    const d = stateRef.current.dino;
    if (d.grounded && !d.ducking) {
      d.vy = -11;
      d.grounded = false;
      d.jumpHeld = true;
      d.jumpHold = 0;
      for (let i = 0; i < 6; i++) {
        stateRef.current.dustParticles.push({
          x: d.x + 10, y: GROUND + d.h,
          vx: -1 - Math.random() * 2, vy: -1 - Math.random() * 1.5,
          life: 15 + Math.random() * 10
        });
      }
    }
  }, []);

  const handleInput = useCallback(() => {
    const s = stateRef.current;
    if (showLoginPrompt) return;
    if (s.state === "paused") {
      s.state = "running";
      setGameState("running");
      setPaused(false);
      return;
    }
    if (s.state === "idle") {
      s.state = "running";
      setGameState("running");
      resetGame();
    } else if (s.state === "over") {
      s.state = "running";
      setGameState("running");
      resetGame();
      setShowLoginPrompt(false);
    } else if (s.state === "running") {
      jump();
    }
  }, [resetGame, jump, showLoginPrompt]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === " " || e.key === "ArrowUp") { e.preventDefault(); handleInput(); }
      if (e.key === "ArrowDown") {
        e.preventDefault();
        const d = stateRef.current.dino;
        if (d.grounded) d.ducking = true;
        else { d.vy = Math.max(d.vy, 8); d.jumpHeld = false; } // caduta rapida in aria
      }
      if (e.key === "Escape") {
        e.preventDefault();
        const s = stateRef.current;
        if (s.state === "running") { s.state = "paused"; setPaused(true); }
        else if (s.state === "paused") { s.state = "running"; setPaused(false); }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === "ArrowDown") stateRef.current.dino.ducking = false;
      if (e.key === " " || e.key === "ArrowUp") stateRef.current.dino.jumpHeld = false;
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKeyUp);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("keyup", onKeyUp); };
  }, [handleInput]);

  const P = 3;

  const drawDinoBody = (ctx: CanvasRenderingContext2D, dx: number, dy: number, ducking: boolean, dead: boolean, animFrame: number) => {
    const d = stateRef.current.dino;
    ctx.fillStyle = ACCENT;

    if (ducking) {
      const bx = dx, by = dy + d.h - d.duckH;
      const duckPixels = [
        [0,4],[1,4],[2,4],[3,4],[4,4],[5,4],[6,4],[7,4],[8,4],[9,4],[10,4],[11,4],[12,4],[13,4],[14,4],[15,4],
        [0,5],[1,5],[2,5],[3,5],[4,5],[5,5],[6,5],[7,5],[8,5],[9,5],[10,5],[11,5],[12,5],[13,5],[14,5],[15,5],[16,5],[17,5],
        [0,6],[1,6],[2,6],[3,6],[4,6],[5,6],[6,6],[7,6],[8,6],[9,6],[10,6],[11,6],[12,6],[13,6],[14,6],[15,6],[16,6],[17,6],
        [4,7],[5,7],[6,7],[7,7],[8,7],[9,7],[10,7],[11,7],[12,7],[13,7],[14,7],[15,7],[16,7],[17,7],
        [13,3],[14,3],[15,3],[16,3],[17,3],[18,3],
        [14,2],[15,2],[16,2],[17,2],[18,2],
        [13,1],[14,1],[15,1],[16,1],[17,1],[18,1],
      ];
      duckPixels.forEach(([px,py]) => ctx.fillRect(bx + px*P, by + py*P, P, P));
      ctx.fillStyle = BG;
      ctx.fillRect(bx + 16*P, by + 2*P, P, P);
      ctx.fillStyle = ACCENT;
      if (animFrame === 0) {
        ctx.fillRect(bx + 4*P, by + 8*P, P, P*2);
        ctx.fillRect(bx + 5*P, by + 8*P, P, P*2);
        ctx.fillRect(bx + 7*P, by + 8*P, P, P);
        ctx.fillRect(bx + 8*P, by + 8*P, P, P);
      } else {
        ctx.fillRect(bx + 4*P, by + 8*P, P, P);
        ctx.fillRect(bx + 5*P, by + 8*P, P, P);
        ctx.fillRect(bx + 7*P, by + 8*P, P, P*2);
        ctx.fillRect(bx + 8*P, by + 8*P, P, P*2);
      }
      return;
    }

    const headPixels = [
      [5,0],[6,0],[7,0],[8,0],[9,0],[10,0],[11,0],
      [4,1],[5,1],[6,1],[7,1],[8,1],[9,1],[10,1],[11,1],
      [4,2],[5,2],[6,2],[7,2],[8,2],[9,2],[10,2],[11,2],
      [4,3],[5,3],[6,3],[7,3],[8,3],[9,3],[10,3],[11,3],
      [4,4],[5,4],[6,4],[7,4],[8,4],[9,4],[10,4],[11,4],
      [6,5],[7,5],[8,5],[9,5],[10,5],[11,5],
      [4,5],[5,5],
    ];
    const bodyPixels = [
      [5,6],[6,6],[7,6],[8,6],
      [3,7],[4,7],[5,7],[6,7],[7,7],[8,7],[9,7],
      [2,8],[3,8],[4,8],[5,8],[6,8],[7,8],[8,8],[9,8],
      [1,9],[2,9],[3,9],[4,9],[5,9],[6,9],[7,9],[8,9],
      [0,10],[1,10],[2,10],[3,10],[4,10],[5,10],[6,10],[7,10],[8,10],
      [0,11],[1,11],[2,11],[3,11],[4,11],[5,11],[6,11],[7,11],
      [1,12],[2,12],[3,12],[4,12],[5,12],[6,12],[7,12],
      [2,13],[3,13],[4,13],[5,13],[6,13],[7,13],
    ];
    const tailPixels = [
      [0,9],[0,8],[-1,8],[-1,7],[-2,7],[-2,6],[-3,6],[-3,5],[-4,5],
    ];
    const armPixels = [[8,6],[9,6],[8,7],[9,7]];

    const bx = dx, by = dy;
    const allPixels = [...headPixels, ...bodyPixels, ...tailPixels, ...armPixels];
    ctx.fillStyle = ACCENT;
    allPixels.forEach(([px,py]) => ctx.fillRect(bx + px*P, by + py*P, P, P));

    if (!dead) {
      ctx.fillStyle = BG;
      ctx.fillRect(bx + 9*P, by + 1*P, P*2, P*2);
    } else {
      ctx.fillStyle = BG;
      ctx.fillRect(bx + 9*P, by + 1*P, P, P);
      ctx.fillRect(bx + 10*P, by + 2*P, P, P);
      ctx.fillRect(bx + 10*P, by + 1*P, P, P);
      ctx.fillRect(bx + 9*P, by + 2*P, P, P);
    }

    ctx.fillStyle = ACCENT;
    if (animFrame === 0) {
      ctx.fillRect(bx + 3*P, by + 14*P, P, P*3);
      ctx.fillRect(bx + 4*P, by + 14*P, P, P*3);
      ctx.fillRect(bx + 4*P, by + 16*P, P*2, P);
      ctx.fillRect(bx + 6*P, by + 14*P, P, P*2);
      ctx.fillRect(bx + 7*P, by + 14*P, P, P*2);
    } else {
      ctx.fillRect(bx + 3*P, by + 14*P, P, P*2);
      ctx.fillRect(bx + 4*P, by + 14*P, P, P*2);
      ctx.fillRect(bx + 6*P, by + 14*P, P, P*3);
      ctx.fillRect(bx + 7*P, by + 14*P, P, P*3);
      ctx.fillRect(bx + 7*P, by + 16*P, P*2, P);
    }
  };

  const drawCactus = (ctx: CanvasRenderingContext2D, o: Obstacle) => {
    ctx.fillStyle = FG;
    const single = 17;
    for (let i = 0; i < (o.count || 1); i++) {
      const cx = o.x + i * (single + 2);
      const cy = o.y;
      const ch = o.h;
      ctx.fillRect(cx + 5, cy, 7, ch);
      ctx.fillRect(cx, cy + ch * 0.25, 5, 4);
      ctx.fillRect(cx, cy + ch * 0.15, 4, ch * 0.15);
      ctx.fillRect(cx, cy + ch * 0.15, 7, 4);
      ctx.fillRect(cx + 12, cy + ch * 0.35, 5, 4);
      ctx.fillRect(cx + 13, cy + ch * 0.2, 4, ch * 0.2);
      ctx.fillRect(cx + 10, cy + ch * 0.35, 7, 4);
      ctx.fillRect(cx + 4, cy, 9, 4);
    }
  };

  const drawPterodactyl = (ctx: CanvasRenderingContext2D, o: Obstacle) => {
    ctx.fillStyle = FG;
    const px = o.x, py = o.y;
    const wingUp = o.fFrame === 0;
    const p = 2;
    const bodyPx = [
      [0,5],[1,5],[2,5],[3,5],[4,5],[5,5],[6,5],[7,5],[8,5],[9,5],
      [1,6],[2,6],[3,6],[4,6],[5,6],[6,6],[7,6],[8,6],
      [3,4],[4,4],[5,4],[6,4],[7,4],[8,4],
      [-1,5],[-2,5],[-3,5],[-4,5],[-1,4],[-2,4],
    ];
    bodyPx.forEach(([bx,by]) => ctx.fillRect(px + bx*p*2, py + by*p*2, p*2, p*2));
    ctx.fillStyle = BG;
    ctx.fillRect(px + 1*p*2, py + 4*p*2, p*2, p*2);
    ctx.fillStyle = FG;
    if (wingUp) {
      const wingPx = [[4,3],[5,3],[6,3],[7,3],[5,2],[6,2],[7,2],[6,1],[7,1],[7,0],[4,7],[5,7],[6,7]];
      wingPx.forEach(([bx,by]) => ctx.fillRect(px + bx*p*2, py + by*p*2, p*2, p*2));
    } else {
      const wingPx = [[4,7],[5,7],[6,7],[7,7],[5,8],[6,8],[7,8],[6,9],[7,9],[7,10],[4,3],[5,3],[6,3]];
      wingPx.forEach(([bx,by]) => ctx.fillRect(px + bx*p*2, py + by*p*2, p*2, p*2));
    }
  };

  const drawGround = (ctx: CanvasRenderingContext2D) => {
    ctx.fillStyle = "hsl(0, 0%, 85%)";
    ctx.fillRect(0, GR_Y, W, 1);
  };

  // Game loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const loop = () => {
      const s = stateRef.current;

      if (s.state === "running") {
        s.frame++;
        s.score += s.speed * 0.05;
        if (s.score > s.hiScore) s.hiScore = Math.floor(s.score);
        // Velocità progressiva basata sul punteggio
        s.speed = BASE_SPEED * speedMultiplierFor(Math.floor(s.score));
        s.groundOffset = (s.groundOffset + s.speed) % W;

        s.dino.fTimer++;
        if (s.dino.fTimer > 8) { s.dino.fTimer = 0; s.dino.frame = 1 - s.dino.frame; }

        if (!s.dino.grounded) {
          // Salto variabile: gravità ridotta finché si tiene premuto e si sale
          const ascending = s.dino.vy < 0;
          const gravity = (s.dino.jumpHeld && ascending) ? 0.35 : 0.7;
          s.dino.vy += gravity;
          s.dino.jumpHold++;
          if (s.dino.jumpHold > 18) s.dino.jumpHeld = false; // tetto al boost
          s.dino.y += s.dino.vy;
          if (s.dino.y >= GROUND) { s.dino.y = GROUND; s.dino.vy = 0; s.dino.grounded = true; s.dino.jumpHeld = false; }
        }

        s.dustParticles.forEach(p => { p.x += p.vx; p.y += p.vy; p.vy += 0.1; p.life--; });
        s.dustParticles = s.dustParticles.filter(p => p.life > 0);

        s.obstacleTimer++;
        if (s.obstacleTimer >= s.nextObstacle) { spawnObstacle(); scheduleObstacle(); }
        s.obstacles.forEach(o => {
          o.x -= s.speed;
          if (o.type === "ptero") { o.fTimer = (o.fTimer || 0) + 1; if (o.fTimer > 10) { o.fTimer = 0; o.fFrame = 1 - (o.fFrame || 0); } }
        });
        s.obstacles = s.obstacles.filter(o => o.x + o.w > -20);

        if (Math.floor(s.score) % 100 === 0 && Math.floor(s.score) > 0 && s.flashTimer === 0) s.flashTimer = 20;
        if (s.flashTimer > 0) { s.flashTimer--; s.flashOn = s.flashTimer % 4 < 2; }

        // Collision
        const dw = s.dino.ducking ? s.dino.duckW : s.dino.w;
        const dh = s.dino.ducking ? s.dino.duckH : s.dino.h;
        const dby = s.dino.ducking ? s.dino.y + s.dino.h - s.dino.duckH : s.dino.y;
        const dr = { x: s.dino.x + 6, y: dby + 4, w: dw - 14, h: dh - 8 };
        for (const o of s.obstacles) {
          const or2 = o.type === "cactus"
            ? { x: o.x + 3, y: o.y + 2, w: o.w - 6, h: o.h - 4 }
            : { x: o.x + 4, y: o.y + 2, w: o.w - 8, h: o.h - 4 };
          if (dr.x < or2.x + or2.w && dr.x + dr.w > or2.x && dr.y < or2.y + or2.h && dr.y + dr.h > or2.y) {
            s.state = "over";
            setGameState("over");
            const finalScore = Math.floor(s.score);
            // Salva hi-score in localStorage
            const prevHi = parseInt(localStorage.getItem(HI_KEY) || "0", 10) || 0;
            if (finalScore > prevHi) localStorage.setItem(HI_KEY, String(finalScore));
            setPendingScore(finalScore);
            if (userRef.current && profileRef.current) {
              saveScore(finalScore);
            } else {
              setShowLoginPrompt(true);
            }
            break;
          }
        }

        setDisplayScore(Math.floor(s.score));
      }

      // Draw
      ctx.fillStyle = BG;
      ctx.fillRect(0, 0, W, H);
      drawGround(ctx);

      s.dustParticles.forEach(p => {
        ctx.fillStyle = MUTED;
        ctx.globalAlpha = p.life / 25;
        ctx.fillRect(p.x, p.y, 3, 3);
        ctx.globalAlpha = 1;
      });

      s.obstacles.forEach(o => {
        if (o.type === "cactus") drawCactus(ctx, o);
        else drawPterodactyl(ctx, o);
      });

      drawDinoBody(ctx, s.dino.x, s.dino.y, s.dino.ducking, s.state === "over", s.dino.frame);

      if (s.flashOn && s.state === "running") {
        ctx.fillStyle = ACCENT;
        ctx.font = "bold 12px monospace";
        ctx.fillText(String(Math.floor(s.score / 100) * 100), W / 2 - 30, H / 2 - 20);
      }

      animRef.current = requestAnimationFrame(loop);
    };

    animRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animRef.current);
  }, []);

  const animRef = useRef<number>(0);

  const leaderboardSection = (
    <div className={isMobile ? "w-full mt-3" : "w-32 shrink-0"}>
      <p className="text-[10px] tracking-widest uppercase text-foreground/50 mb-2 text-center">
        top {isMobile ? 3 : 10}
      </p>
      <div className="space-y-0">
        {leaderboard.length === 0 && (
          <p className="text-[10px] text-foreground/30 text-center">—</p>
        )}
        {leaderboard.map((entry, i) => (
          <div
            key={entry.id}
            className="flex justify-between text-[10px] py-[3px]"
            style={{ borderBottom: i < leaderboard.length - 1 ? "1px solid hsl(0, 0%, 8%)" : "none" }}
          >
            <span className="text-foreground truncate mr-2">
              {i + 1}. {entry.player_name}
            </span>
            <span className="tabular-nums shrink-0" style={{ color: "#e42500" }}>
              {entry.score}
            </span>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div className={isMobile ? "flex flex-col h-full px-2 py-3 relative" : "flex items-center gap-6 h-full px-4 py-3 relative"}>
      <div
        className="flex-1 flex flex-col items-center cursor-pointer outline-none"
        onClick={handleInput}
        onTouchStart={handleInput}
        tabIndex={-1}
      >
        <div className="w-full flex justify-between items-center mb-1">
          <p className="text-xs tracking-widest uppercase text-foreground">dino</p>
          <div className="flex gap-4">
            <span className="text-[10px] tracking-widest text-foreground/40">
              HI {String(stateRef.current.hiScore).padStart(5, "0")}
            </span>
            <span className="text-xs tabular-nums text-accent">
              {String(displayScore).padStart(5, "0")}
            </span>
          </div>
        </div>
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          className="w-full"
          style={{ maxHeight: 150, imageRendering: "pixelated" }}
        />
        {gameState === "idle" && !paused && (
          <p className="text-[10px] tracking-widest uppercase text-foreground/50 mt-1">
            {user && profile ? <>spazio/↑ salta · ↓ abbassa · esc pausa · <span className="text-foreground">{profile.nickname}</span></> : "spazio per iniziare · ↓ abbassa · esc pausa"}
          </p>
        )}
        {gameState === "running" && paused && (
          <p className="text-[10px] tracking-widest uppercase text-accent mt-1">
            pausa · esc per riprendere
          </p>
        )}
        {gameState === "over" && !showLoginPrompt && (
          <p className="text-[10px] tracking-widest uppercase text-accent mt-1">
            game over · {displayScore}
          </p>
        )}
      </div>

      {leaderboardSection}

      {/* Login prompt for non-authenticated users */}
      {showLoginPrompt && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-background/85" onClick={(e) => e.stopPropagation()}>
          <div className="bg-background border border-foreground/20 p-5 flex flex-col items-center gap-3" style={{ minWidth: 240 }}>
            <p className="text-xs tracking-widest uppercase text-accent">
              game over · {pendingScore}
            </p>
            <p className="text-xs text-foreground/70 text-center">
              accedi per salvare il tuo punteggio
            </p>
            <div className="flex gap-3 mt-1">
              <Link
                to="/login"
                className="text-[10px] tracking-widest uppercase bg-accent text-background px-3 py-1.5 hover:opacity-90"
                onClick={(e) => e.stopPropagation()}
              >
                accedi
              </Link>
              <button
                onClick={(e) => { e.stopPropagation(); setShowLoginPrompt(false); }}
                className="text-[10px] tracking-widest uppercase text-foreground/40 hover:text-foreground"
              >
                chiudi
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default DinoGame;
