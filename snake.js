
(() => {
    // ─────────────────────────────────────
    // DOM ELEMENTS
    // ─────────────────────────────────────
    const canvas = document.getElementById('gameCanvas');
    const ctx = canvas.getContext('2d');
    const gameWrapper = document.getElementById('gameWrapper');
    const scoreDisplay = document.getElementById('scoreDisplay');
    const highScoreDisplay = document.getElementById('highScoreDisplay');
    const highScoreBox = document.getElementById('highScoreBox');
    const restartHint = document.getElementById('restartHint');
    const diffButtons = document.querySelectorAll('.diff-btn');
    const touchBtns = document.querySelectorAll('.ctrl-btn');

    // ─────────────────────────────────────
    // CONSTANTS
    // ─────────────────────────────────────
    const GRID_SIZE = 20; // 20x20 grid
    const INTERNAL_SIZE = 500; // Internal canvas resolution
    const CELL_SIZE = INTERNAL_SIZE / GRID_SIZE; // 25px per cell

    const SPEEDS = {
        easy: 170,
        medium: 110,
        hard: 60,
    };

    const DIRECTION = {
        up: { x: 0, y: -1 },
        down: { x: 0, y: 1 },
        left: { x: -1, y: 0 },
        right: { x: 1, y: 0 },
    };

    const OPPOSITE = {
        up: 'down',
        down: 'up',
        left: 'right',
        right: 'left',
    };

    // ─────────────────────────────────────
    // GAME STATE
    // ─────────────────────────────────────
    let snake = [];
    let food = null;
    let currentDirection = 'right';
    let nextDirection = 'right';
    let score = 0;
    let highScore = 0;
    let gameState = 'IDLE'; // IDLE | PLAYING | PAUSED | GAME_OVER
    let difficulty = 'medium';
    let currentSpeed = SPEEDS[difficulty];
    let accumulator = 0;
    let lastTime = 0;
    let animationId = null;
    let particles = [];
    let foodPulseAngle = 0;

    // ─────────────────────────────────────
    // LOCAL STORAGE
    // ─────────────────────────────────────
    function loadHighScore() {
        try {
            const saved = localStorage.getItem('snakeNeonHighScore');
            return saved ? parseInt(saved, 10) : 0;
        } catch (e) {
            return 0;
        }
    }

    function saveHighScore(val) {
        try {
            localStorage.setItem('snakeNeonHighScore', val.toString());
        } catch (e) {
            // Storage not available
        }
    }

    // ─────────────────────────────────────
    // CANVAS SETUP
    // ─────────────────────────────────────
    function setupCanvas() {
        canvas.width = INTERNAL_SIZE;
        canvas.height = INTERNAL_SIZE;
        canvas.style.width = '100%';
        canvas.style.height = '100%';
    }

    // ─────────────────────────────────────
    // GAME FUNCTIONS
    // ─────────────────────────────────────
    function getRandomGridPos() {
        return {
            x: Math.floor(Math.random() * GRID_SIZE),
            y: Math.floor(Math.random() * GRID_SIZE),
        };
    }

    function isOnSnake(pos, includeHead = true) {
        const startIdx = includeHead ? 0 : 1;
        for (let i = startIdx; i < snake.length; i++) {
            if (snake[i].x === pos.x && snake[i].y === pos.y) return true;
        }
        return false;
    }

    function spawnFood() {
        if (snake.length >= GRID_SIZE * GRID_SIZE) return null; // Win condition
        let pos;
        let attempts = 0;
        const maxAttempts = GRID_SIZE * GRID_SIZE * 10;
        do {
            pos = getRandomGridPos();
            attempts++;
            if (attempts > maxAttempts) return null; // Fallback
        } while (isOnSnake(pos, true));
        return pos;
    }

    function spawnParticles(x, y, count = 12) {
        for (let i = 0; i < count; i++) {
            const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
            const speed = 1.5 + Math.random() * 3;
            particles.push({
                x: x * CELL_SIZE + CELL_SIZE / 2,
                y: y * CELL_SIZE + CELL_SIZE / 2,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                life: 1,
                decay: 0.02 + Math.random() * 0.04,
                size: 1.5 + Math.random() * 2.5,
            });
        }
    }

    function initGame() {
        // Start snake in the middle, length 3, heading right
        const midY = Math.floor(GRID_SIZE / 2);
        const midX = Math.floor(GRID_SIZE / 2);
        snake = [
            { x: midX, y: midY },
            { x: midX - 1, y: midY },
            { x: midX - 2, y: midY },
        ];
        currentDirection = 'right';
        nextDirection = 'right';
        score = 0;
        particles = [];
        food = spawnFood();
        if (!food) food = { x: 5, y: 5 }; // fallback
        updateScoreDisplay();
        gameWrapper.classList.remove('game-over-state');
        restartHint.classList.remove('visible');
        gameState = 'IDLE';
        accumulator = 0;
        lastTime = performance.now();
    }

    function resetGame() {
        initGame();
        gameState = 'IDLE';
    }

    function gameOver() {
        gameState = 'GAME_OVER';
        gameWrapper.classList.add('game-over-state');
        restartHint.classList.add('visible');
        if (score > highScore) {
            highScore = score;
            saveHighScore(highScore);
            updateScoreDisplay();
        }
        // Spawn red particles along the snake
        for (const seg of snake) {
            spawnParticles(seg.x, seg.y, 4);
        }
    }

    function updateScoreDisplay() {
        scoreDisplay.textContent = score;
        highScoreDisplay.textContent = highScore;
        if (score > 0 && score >= highScore && highScore > 0) {
            highScoreBox.classList.add('highlight');
        }
    }

    function setDifficulty(level) {
        if (difficulty === level) return;
        difficulty = level;
        currentSpeed = SPEEDS[level];
        // Update active button
        diffButtons.forEach(btn => {
            btn.classList.toggle('active', btn.dataset.level === level);
        });
        // If game is idle, restart accumulator to avoid immediate tick
        if (gameState === 'IDLE') {
            accumulator = 0;
        }
    }

    // ─────────────────────────────────────
    // UPDATE
    // ─────────────────────────────────────
    function update() {
        if (gameState !== 'PLAYING') return;

        // Apply queued direction
        currentDirection = nextDirection;

        // Calculate new head position
        const head = snake[0];
        const dir = DIRECTION[currentDirection];
        const newHead = { x: head.x + dir.x, y: head.y + dir.y };

        // Wall collision
        if (newHead.x < 0 || newHead.x >= GRID_SIZE || newHead.y < 0 || newHead.y >= GRID_SIZE) {
            gameOver();
            return;
        }

        // Self collision (check against all segments except the tail which will move)
        // We'll check after moving, but for now check if newHead matches any existing segment
        // excluding the last tail segment (since it will be removed unless food is eaten)
        let willEatFood = food && newHead.x === food.x && newHead.y === food.y;
        let tailWillMove = !willEatFood;

        for (let i = 0; i < snake.length - (tailWillMove ? 1 : 0); i++) {
            if (snake[i].x === newHead.x && snake[i].y === newHead.y) {
                gameOver();
                return;
            }
        }

        // Move snake
        snake.unshift(newHead);

        if (willEatFood) {
            // Grow: don't remove tail
            score += 10;
            updateScoreDisplay();
            spawnParticles(food.x, food.y, 16);
            food = spawnFood();
            if (!food) {
                // Win! (board full) - treat as game over with win message
                gameState = 'GAME_OVER';
                gameWrapper.classList.add('game-over-state');
                restartHint.classList.add('visible');
                restartHint.textContent = '🎉 ¡COMPLETADO! Presiona ESPACIO para reiniciar';
                if (score > highScore) {
                    highScore = score;
                    saveHighScore(highScore);
                    updateScoreDisplay();
                }
                return;
            }
        } else {
            // Remove tail
            snake.pop();
        }
    }

    // ─────────────────────────────────────
    // DRAW
    // ─────────────────────────────────────
    function drawGrid() {
        ctx.strokeStyle = 'rgba(255,255,255,0.015)';
        ctx.lineWidth = 0.5;
        for (let x = 0; x <= GRID_SIZE; x++) {
            const px = x * CELL_SIZE;
            ctx.beginPath();
            ctx.moveTo(px, 0);
            ctx.lineTo(px, INTERNAL_SIZE);
            ctx.stroke();
        }
        for (let y = 0; y <= GRID_SIZE; y++) {
            const py = y * CELL_SIZE;
            ctx.beginPath();
            ctx.moveTo(0, py);
            ctx.lineTo(INTERNAL_SIZE, py);
            ctx.stroke();
        }
    }

    function drawSnakeSegment(x, y, isHead, index, total) {
        const px = x * CELL_SIZE;
        const py = y * CELL_SIZE;
        const padding = isHead ? 1.5 : 2.5;
        const radius = isHead ? 6 : 5;

        // Body gradient: bright head to slightly dimmer tail
        const t = total > 1 ? index / (total - 1) : 0;
        const glowIntensity = isHead ? 1 : Math.max(0.3, 0.75 - t * 0.45);

        // Color
        const r = Math.round(0 + (0 * glowIntensity));
        const g = Math.round(220 + (35 * glowIntensity));
        const b = Math.round(100 + (36 * glowIntensity));
        const alpha = 0.85 + glowIntensity * 0.15;

        ctx.save();
        const cx = px + CELL_SIZE / 2;
        const cy = py + CELL_SIZE / 2;
        const w = CELL_SIZE - padding * 2;
        const h = CELL_SIZE - padding * 2;

        // Glow shadow
        ctx.shadowColor = `rgba(0,255,136,${0.5 * glowIntensity})`;
        ctx.shadowBlur = isHead ? 14 : 6 + glowIntensity * 5;

        // Fill
        const grad = ctx.createLinearGradient(cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2);
        grad.addColorStop(0, `rgba(${r},${Math.min(255,g+20)},${Math.min(255,b+30)},${alpha})`);
        grad.addColorStop(1, `rgba(${r},${g},${b},${alpha})`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(cx - w / 2, cy - h / 2, w, h, radius);
        ctx.fill();

        // Inner highlight on head
        if (isHead) {
            ctx.shadowBlur = 0;
            ctx.fillStyle = 'rgba(255,255,255,0.2)';
            ctx.beginPath();
            ctx.roundRect(cx - w / 4, cy - h / 3, w / 2.5, h / 3, 3);
            ctx.fill();

            // Eyes
            const eyeSize = 3.5;
            ctx.fillStyle = '#000';
            const dir = DIRECTION[currentDirection];
            let eyeOffX = 0,
                eyeOffY = 0;
            if (dir.x === 1) { eyeOffX = 5;
                eyeOffY = 5; } else if (dir.x === -1) { eyeOffX = -5;
                eyeOffY = 5; } else if (dir.y === 1) { eyeOffX = 5;
                eyeOffY = 5; } else if (dir.y === -1) { eyeOffX = 5;
                eyeOffY = -5; }

            if (dir.y !== 0) {
                // Vertical movement: eyes left/right
                ctx.beginPath();
                ctx.arc(cx - 6, cy + eyeOffY * 0.6, eyeSize, 0, Math.PI * 2);
                ctx.fill();
                ctx.beginPath();
                ctx.arc(cx + 6, cy + eyeOffY * 0.6, eyeSize, 0, Math.PI * 2);
                ctx.fill();
            } else {
                // Horizontal movement: eyes top/bottom
                ctx.beginPath();
                ctx.arc(cx + eyeOffX * 0.6, cy - 6, eyeSize, 0, Math.PI * 2);
                ctx.fill();
                ctx.beginPath();
                ctx.arc(cx + eyeOffX * 0.6, cy + 6, eyeSize, 0, Math.PI * 2);
                ctx.fill();
            }
        }

        ctx.restore();
    }

    function drawFood() {
        if (!food) return;
        const px = food.x * CELL_SIZE;
        const py = food.y * CELL_SIZE;
        const cx = px + CELL_SIZE / 2;
        const cy = py + CELL_SIZE / 2;

        foodPulseAngle += 0.06;
        const pulse = 1 + Math.sin(foodPulseAngle) * 0.25;
        const glowPulse = 0.6 + Math.sin(foodPulseAngle * 1.3) * 0.4;

        ctx.save();
        ctx.shadowColor = `rgba(255,45,120,${glowPulse})`;
        ctx.shadowBlur = 14 + Math.sin(foodPulseAngle) * 6;

        const baseSize = (CELL_SIZE / 2.6) * pulse;
        const size = Math.max(6, baseSize);

        // Outer glow ring
        ctx.fillStyle = `rgba(255,45,120,${0.3 * glowPulse})`;
        ctx.beginPath();
        ctx.arc(cx, cy, size + 3, 0, Math.PI * 2);
        ctx.fill();

        // Main food body
        const grad = ctx.createRadialGradient(cx, cy, size * 0.2, cx, cy, size);
        grad.addColorStop(0, '#ff6b9d');
        grad.addColorStop(0.6, '#ff2d78');
        grad.addColorStop(1, '#c01850');
        ctx.fillStyle = grad;
        ctx.shadowBlur = 18 + Math.sin(foodPulseAngle) * 8;
        ctx.beginPath();
        ctx.arc(cx, cy, size, 0, Math.PI * 2);
        ctx.fill();

        // Bright specular highlight
        ctx.shadowBlur = 0;
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        ctx.beginPath();
        ctx.arc(cx - size * 0.25, cy - size * 0.3, size * 0.28, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
    }

    function drawParticles() {
        for (let i = particles.length - 1; i >= 0; i--) {
            const p = particles[i];
            p.x += p.vx;
            p.y += p.vy;
            p.life -= p.decay;
            if (p.life <= 0) {
                particles.splice(i, 1);
                continue;
            }
            ctx.save();
            ctx.globalAlpha = p.life;
            ctx.fillStyle = '#ff2d78';
            ctx.shadowColor = 'rgba(255,45,120,0.8)';
            ctx.shadowBlur = 4;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }
    }

    function drawOverlay(text, subtext = '', color = '#ffffff') {
        // Semi-transparent backdrop
        ctx.fillStyle = 'rgba(0,0,0,0.65)';
        ctx.fillRect(0, 0, INTERNAL_SIZE, INTERNAL_SIZE);

        // Main text
        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.shadowColor = color;
        ctx.shadowBlur = 25;
        ctx.fillStyle = color;
        ctx.font = 'bold 36px "Segoe UI", "Inter", system-ui, sans-serif';
        ctx.fillText(text, INTERNAL_SIZE / 2, INTERNAL_SIZE / 2 - 14);
        ctx.shadowBlur = 0;

        if (subtext) {
            ctx.fillStyle = 'rgba(255,255,255,0.8)';
            ctx.font = 'bold 15px "Segoe UI", "Inter", system-ui, sans-serif';
            ctx.fillText(subtext, INTERNAL_SIZE / 2, INTERNAL_SIZE / 2 + 30);
        }
        ctx.restore();
    }

    function draw() {
        ctx.clearRect(0, 0, INTERNAL_SIZE, INTERNAL_SIZE);

        // Background
        ctx.fillStyle = '#080812';
        ctx.fillRect(0, 0, INTERNAL_SIZE, INTERNAL_SIZE);

        // Subtle grid
        drawGrid();

        // Draw food
        drawFood();

        // Draw snake
        const total = snake.length;
        for (let i = 0; i < snake.length; i++) {
            drawSnakeSegment(snake[i].x, snake[i].y, i === 0, i, total);
        }

        // Draw particles
        drawParticles();

        // State overlays
        if (gameState === 'IDLE') {
            drawOverlay('SNAKE NEON', 'Presiona una flecha para empezar', '#00ff88');
        } else if (gameState === 'PAUSED') {
            drawOverlay('PAUSA', 'Presiona ESPACIO para continuar', '#00e5ff');
        } else if (gameState === 'GAME_OVER') {
            const isWin = snake.length >= GRID_SIZE * GRID_SIZE;
            const msg = isWin ? '¡COMPLETADO!' : 'GAME OVER';
            const sub = `Puntuación: ${score}`;
            drawOverlay(msg, sub, isWin ? '#ffe600' : '#ff2d78');
        }
    }

    // ─────────────────────────────────────
    // GAME LOOP
    // ─────────────────────────────────────
    function gameLoop(timestamp) {
        if (!lastTime) lastTime = timestamp;
        let delta = timestamp - lastTime;
        lastTime = timestamp;

        // Clamp delta to avoid huge jumps (e.g., tab was backgrounded)
        if (delta > 500) delta = 500;

        if (gameState === 'PLAYING') {
            accumulator += delta;
            while (accumulator >= currentSpeed) {
                update();
                accumulator -= currentSpeed;
                if (gameState !== 'PLAYING') {
                    accumulator = 0;
                    break;
                }
            }
        }

        // Always draw (for particles and overlays)
        draw();

        // Update particles even when not playing
        if (gameState !== 'PLAYING' && particles.length > 0) {
            // Update particles at ~60fps equivalent
            for (let i = particles.length - 1; i >= 0; i--) {
                particles[i].x += particles[i].vx;
                particles[i].y += particles[i].vy;
                particles[i].life -= particles[i].decay;
                if (particles[i].life <= 0) particles.splice(i, 1);
            }
        }

        animationId = requestAnimationFrame(gameLoop);
    }

    // ─────────────────────────────────────
    // INPUT HANDLING
    // ─────────────────────────────────────
    function handleDirectionInput(dir) {
        if (gameState === 'IDLE') {
            // Start the game
            nextDirection = dir;
            currentDirection = dir;
            gameState = 'PLAYING';
            gameWrapper.classList.remove('game-over-state');
            restartHint.classList.remove('visible');
            restartHint.textContent = 'Presiona ESPACIO o toca para reiniciar';
            accumulator = 0;
            lastTime = performance.now();
            return;
        }
        if (gameState === 'PLAYING') {
            // Prevent reversal
            if (OPPOSITE[dir] !== currentDirection) {
                nextDirection = dir;
            }
            return;
        }
        if (gameState === 'GAME_OVER') {
            // Allow direction input to restart too
            resetGame();
            nextDirection = dir;
            currentDirection = dir;
            gameState = 'PLAYING';
            gameWrapper.classList.remove('game-over-state');
            restartHint.classList.remove('visible');
            restartHint.textContent = 'Presiona ESPACIO o toca para reiniciar';
            accumulator = 0;
            lastTime = performance.now();
        }
    }

    function handleRestartInput() {
        if (gameState === 'GAME_OVER') {
            resetGame();
            gameState = 'IDLE';
            gameWrapper.classList.remove('game-over-state');
            restartHint.classList.remove('visible');
            restartHint.textContent = 'Presiona ESPACIO o toca para reiniciar';
            accumulator = 0;
            lastTime = performance.now();
        } else if (gameState === 'PAUSED') {
            gameState = 'PLAYING';
            accumulator = 0;
            lastTime = performance.now();
        } else if (gameState === 'PLAYING') {
            gameState = 'PAUSED';
        }
    }

    // Keyboard
    document.addEventListener('keydown', (e) => {
        const key = e.key.toLowerCase();
        const dirMap = {
            'arrowup': 'up',
            'arrowdown': 'down',
            'arrowleft': 'left',
            'arrowright': 'right',
            'w': 'up',
            's': 'down',
            'a': 'left',
            'd': 'right',
        };

        if (dirMap[key]) {
            e.preventDefault();
            handleDirectionInput(dirMap[key]);
        } else if (key === ' ' || key === 'spacebar' || key === 'p') {
            e.preventDefault();
            handleRestartInput();
        }
    });

    // Touch buttons
    touchBtns.forEach(btn => {
        btn.addEventListener('pointerdown', (e) => {
            e.preventDefault();
            e.stopPropagation();
            const dir = btn.dataset.dir;
            if (dir) {
                btn.classList.add('pressed');
                handleDirectionInput(dir);
            }
        });
        btn.addEventListener('pointerup', (e) => {
            e.preventDefault();
            btn.classList.remove('pressed');
        });
        btn.addEventListener('pointerleave', (e) => {
            btn.classList.remove('pressed');
        });
        btn.addEventListener('pointercancel', (e) => {
            btn.classList.remove('pressed');
        });
        // Prevent double-tap zoom on buttons
        btn.addEventListener('touchstart', (e) => {
            e.preventDefault();
        });
    });

    // Canvas tap for restart
    canvas.addEventListener('click', (e) => {
        if (gameState === 'GAME_OVER') {
            handleRestartInput();
        }
    });

    // Difficulty buttons
    diffButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            setDifficulty(btn.dataset.level);
        });
        btn.addEventListener('pointerdown', (e) => {
            e.preventDefault();
        });
    });

    // Prevent scrolling on game wrapper touch
    gameWrapper.addEventListener('touchmove', (e) => {
        e.preventDefault();
    }, { passive: false });

    // ─────────────────────────────────────
    // INITIALIZATION
    // ─────────────────────────────────────
    function startApp() {
        setupCanvas();
        highScore = loadHighScore();
        updateScoreDisplay();
        initGame();
        lastTime = performance.now();
        animationId = requestAnimationFrame(gameLoop);
    }

    // Handle window resize (update canvas CSS is automatic via % width)
    window.addEventListener('resize', () => {
        // Canvas internal resolution stays the same; CSS handles scaling
    });

    // Start
    startApp();

    // ─────────────────────────────────────
    // Cleanup on page unload (good practice)
    // ─────────────────────────────────────
    window.addEventListener('beforeunload', () => {
        if (animationId) {
            cancelAnimationFrame(animationId);
        }
        if (score > highScore) {
            saveHighScore(score);
        }
    });
})();
