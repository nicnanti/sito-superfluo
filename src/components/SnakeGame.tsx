import { useState, useEffect, useCallback, useRef } from "react";

const GRID_SIZE = 15;
const CELL_SIZE = 1; // relative, rendered via CSS grid
const INITIAL_SPEED = 250;

type Direction = "UP" | "DOWN" | "LEFT" | "RIGHT";
type Point = { x: number; y: number };

const SnakeGame = () => {
  const [snake, setSnake] = useState<Point[]>([{ x: 7, y: 7 }]);
  const [food, setFood] = useState<Point>({ x: 3, y: 3 });
  const [direction, setDirection] = useState<Direction>("RIGHT");
  const [gameOver, setGameOver] = useState(false);
  const [score, setScore] = useState(0);
  const [started, setStarted] = useState(false);
  const dirRef = useRef<Direction>("RIGHT");
  const gameRef = useRef<NodeJS.Timeout | null>(null);

  const spawnFood = useCallback((currentSnake: Point[]): Point => {
    let pos: Point;
    do {
      pos = {
        x: Math.floor(Math.random() * GRID_SIZE),
        y: Math.floor(Math.random() * GRID_SIZE),
      };
    } while (currentSnake.some((s) => s.x === pos.x && s.y === pos.y));
    return pos;
  }, []);

  const resetGame = useCallback(() => {
    const initial = [{ x: 7, y: 7 }];
    setSnake(initial);
    setFood(spawnFood(initial));
    setDirection("RIGHT");
    dirRef.current = "RIGHT";
    setGameOver(false);
    setScore(0);
    setStarted(true);
  }, [spawnFood]);

  const tick = useCallback(() => {
    setSnake((prev) => {
      const head = { ...prev[0] };
      const dir = dirRef.current;

      if (dir === "UP") head.y -= 1;
      if (dir === "DOWN") head.y += 1;
      if (dir === "LEFT") head.x -= 1;
      if (dir === "RIGHT") head.x += 1;

      // Wall collision
      if (head.x < 0 || head.x >= GRID_SIZE || head.y < 0 || head.y >= GRID_SIZE) {
        setGameOver(true);
        setStarted(false);
        return prev;
      }

      // Self collision
      if (prev.some((s) => s.x === head.x && s.y === head.y)) {
        setGameOver(true);
        setStarted(false);
        return prev;
      }

      const newSnake = [head, ...prev];

      // Eat food
      setFood((currentFood) => {
        if (head.x === currentFood.x && head.y === currentFood.y) {
          setScore((s) => s + 1);
          const spawned = spawnFood(newSnake);
          return spawned;
        }
        newSnake.pop();
        return currentFood;
      });

      return newSnake;
    });
  }, [spawnFood]);

  // Game loop
  useEffect(() => {
    if (started && !gameOver) {
      gameRef.current = setInterval(tick, INITIAL_SPEED);
      return () => {
        if (gameRef.current) clearInterval(gameRef.current);
      };
    }
  }, [started, gameOver, tick]);

  // Keyboard controls
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (!started && !gameOver) {
        setStarted(true);
        return;
      }
      if (gameOver) {
        resetGame();
        return;
      }

      const dir = dirRef.current;
      switch (e.key) {
        case "ArrowUp":
        case "w":
          if (dir !== "DOWN") { dirRef.current = "UP"; setDirection("UP"); }
          break;
        case "ArrowDown":
        case "s":
          if (dir !== "UP") { dirRef.current = "DOWN"; setDirection("DOWN"); }
          break;
        case "ArrowLeft":
        case "a":
          if (dir !== "RIGHT") { dirRef.current = "LEFT"; setDirection("LEFT"); }
          break;
        case "ArrowRight":
        case "d":
          if (dir !== "LEFT") { dirRef.current = "RIGHT"; setDirection("RIGHT"); }
          break;
      }
    };

    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [started, gameOver, resetGame]);

  // Touch controls
  const touchStart = useRef<Point | null>(null);

  const handleTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    touchStart.current = { x: t.clientX, y: t.clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (!touchStart.current) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - touchStart.current.x;
    const dy = t.clientY - touchStart.current.y;

    if (!started && !gameOver) { setStarted(true); return; }
    if (gameOver) { resetGame(); return; }

    const dir = dirRef.current;
    if (Math.abs(dx) > Math.abs(dy)) {
      if (dx > 20 && dir !== "LEFT") { dirRef.current = "RIGHT"; setDirection("RIGHT"); }
      else if (dx < -20 && dir !== "RIGHT") { dirRef.current = "LEFT"; setDirection("LEFT"); }
    } else {
      if (dy > 20 && dir !== "UP") { dirRef.current = "DOWN"; setDirection("DOWN"); }
      else if (dy < -20 && dir !== "DOWN") { dirRef.current = "UP"; setDirection("UP"); }
    }
  };

  return (
    <div
      className="flex flex-col items-center justify-between h-full p-4 outline-none"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      tabIndex={-1}
    >
      {/* Title */}
      <p className="text-xs tracking-widest uppercase text-center text-foreground">
        snake
      </p>

      {/* Grid */}
      <div
        className="border border-foreground/10"
        style={{
          display: "grid",
          gridTemplateColumns: `repeat(${GRID_SIZE}, 1fr)`,
          gridTemplateRows: `repeat(${GRID_SIZE}, 1fr)`,
          width: "100%",
          maxWidth: 220,
          aspectRatio: "1",
        }}
      >
        {Array.from({ length: GRID_SIZE * GRID_SIZE }).map((_, i) => {
          const x = i % GRID_SIZE;
          const y = Math.floor(i / GRID_SIZE);
          const isHead = snake[0]?.x === x && snake[0]?.y === y;
          const isSnake = snake.some((s) => s.x === x && s.y === y);
          const isFood = food.x === x && food.y === y;

          return (
            <div
              key={i}
              style={{
                aspectRatio: "1",
                backgroundColor: isHead
                  ? "hsl(var(--accent))"
                  : isSnake
                  ? "hsl(var(--accent))"
                  : isFood
                  ? "hsl(var(--accent))"
                  : "transparent",
                borderRadius: isFood ? "50%" : isHead ? "2px" : "1px",
                opacity: isFood ? 0.7 : 1,
                transition: "background-color 0.05s",
              }}
            />
          );
        })}
      </div>

      {/* Score / Status */}
      <div className="text-center">
        {!started && !gameOver && (
          <p className="text-[10px] tracking-widest uppercase text-foreground/50">
            press any key
          </p>
        )}
        {gameOver && (
          <p className="text-[10px] tracking-widest uppercase text-accent">
            game over · {score}
          </p>
        )}
        {started && !gameOver && (
          <p className="text-xs tabular-nums text-accent">{score}</p>
        )}
      </div>
    </div>
  );
};

export default SnakeGame;
