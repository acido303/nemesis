'use strict';

// ─────────────────────────────────────────────
// CONSTANTS
// ─────────────────────────────────────────────
const CW = 1024;
const CH = 576;

const GS = {
    TITLE:       0,
    PLAYING:     1,
    PAUSED:      2,
    RESPAWN:     3,
    GAME_OVER:   4,
    VICTORY:     5,
    NAME_ENTRY:  6,
    HIGH_SCORES: 7,
    STAGE_CLEAR: 8,
    CONTINUE:    9
};

const PU_NAMES = ['SPEED UP','MISSILE','DOUBLE','LASER','MULTIPLE','?'];

const DIFFICULTIES  = ['EASY','MEDIUM','HARD'];
const DIFF_SCALES   = [0.55, 0.78, 1.0];   // speed multiplier per difficulty
let   selectedDiffIdx = 2;                  // default: HARD
let   DIFF_SCALE      = 1.0;               // set on game start
let   _titleMenuRow   = 0;                 // 0=difficulty 1=music vol 2=fx vol 3=music player
let   _titleBgIdx    = 0;                 // index into STAGE_THEMES for title preview (O/P keys)
let   _titleMusicIdx  = 0;                // index into MUSIC_PLAYER_TRACKS

const STAGE_TRACKS    = ['gameplay_01', 'gameplay_02', 'gameplay_03', 'gameplay_04',
                          'gameplay_05', 'gameplay_06', 'gameplay_07', 'gameplay_08'];
const MUSIC_PLAYER_TRACKS = [
    { key: 'menu',        label: 'MENU THEME'  },
    { key: 'gameplay_01', label: 'STAGE  1'    },
    { key: 'gameplay_02', label: 'STAGE  2'    },
    { key: 'gameplay_03', label: 'STAGE  3'    },
    { key: 'gameplay_04', label: 'STAGE  4'    },
    { key: 'gameplay_05', label: 'STAGE  5'    },
    { key: 'gameplay_06', label: 'STAGE  6'    },
    { key: 'gameplay_07', label: 'STAGE  7'    },
    { key: 'gameplay_08', label: 'STAGE  8'    },
    { key: 'hiscores',    label: 'HI-SCORES'   },
    { key: 'gameover',    label: 'GAME OVER'   },
];
const STAGE_THEMES    = ['skies', 'forest', 'desert', 'moon', 'forest', 'skies', 'moon', 'desert'];
const TOTAL_STAGES    = 8;
const STAGE_DURATION  = 5400;   // 90 seconds at 60 fps
const BOSS_SPAWN_TIME = Math.floor(STAGE_DURATION * 0.85); // ~76 s

// ─────────────────────────────────────────────
// HIGH SCORES
// ─────────────────────────────────────────────
const HS_KEY   = 'nemesis_scores';
const HS_MAX   = 10;
const HS_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

class HighScoreManager {
    constructor() {
        this.scores = JSON.parse(localStorage.getItem(HS_KEY) || '[]');
    }
    qualifies(score) {
        return score > 0 && (this.scores.length < HS_MAX || score > this.scores[this.scores.length - 1].score);
    }
    add(name, score) {
        this.scores.push({ name, score });
        this.scores.sort((a, b) => b.score - a.score);
        this.scores = this.scores.slice(0, HS_MAX);
        localStorage.setItem(HS_KEY, JSON.stringify(this.scores));
    }
}

// ─────────────────────────────────────────────
// UTILITIES
// ─────────────────────────────────────────────
function rand(a, b)    { return Math.random() * (b - a) + a; }
function randInt(a, b) { return Math.floor(rand(a, b + 1)); }

function overlap(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x &&
           a.y < b.y + b.h && a.y + a.h > b.y;
}

function lerp(a, b, t) { return a + (b - a) * t; }

// ─────────────────────────────────────────────
// ASSET LOADER  (canvas fallbacks for every asset)
// ─────────────────────────────────────────────
class AssetLoader {
    constructor() {
        this.images = {};
        this.total  = 0;
        this.loaded = 0;
        this.failed = 0;
    }

    load(key, src) {
        this.total++;
        const img = new Image();
        img.onload  = () => { this.images[key] = img; this.loaded++; };
        img.onerror = () => {
            console.warn(`Asset missing: ${src}`);
            this.images[key] = this._placeholder(key);
            this.loaded++; this.failed++;
        };
        img.src = src;
    }

    _placeholder(key) {
        const w = 32, h = 32;
        const c = document.createElement('canvas');
        c.width = w; c.height = h;
        const x = c.getContext('2d');
        x.fillStyle = '#f0f';
        x.fillRect(0, 0, w, h);
        x.fillStyle = '#000';
        x.font = '6px monospace';
        x.fillText(key.slice(0,6), 2, 12);
        const img = new Image();
        img.src = c.toDataURL();
        return img;
    }

    get done() { return this.loaded >= this.total; }

    get(key) { return this.images[key] || null; }

    loadAll() {
        const list = {
            'player_ship'        : '/assets/tiny_ship.png',
            'player_thruster'    : '/assets/player_thruster.png',
            'enemy_fighter'      : '/assets/enemy_fighter_01.png',
            'enemy_gunship'      : '/assets/enemy_fighter_a.png',
            'enemy_interceptor'  : '/assets/enemy_fighter_b.png',
            'enemy_moai'         : '/assets/enemy_moai_indie.png',
            'enemy_turret'       : '/assets/enemy_turret_01.png',
            'boss_body'          : '/assets/boss_bigcore_body.png',
            'boss_core'          : '/assets/boss_bigcore_core.png',
            'bullet_player'      : '/assets/bullet_player.png',
            'laser_beam'         : '/assets/laser_beam.png',
            'force_bar'          : '/assets/force_bar.png',
            'plasma_beam'        : '/assets/plasma_beam.png',
            'missile'            : '/assets/missile.png',
            'enemy_bullet'       : '/assets/enemy_bullet.png',
            'option_orb'         : '/assets/option_orb.png',
            'fireball_orb'       : '/assets/fireball_orb.png',
            'capsule'            : '/assets/power_capsule_red.png',
            'exp1'               : '/assets/explosion_01.png',
            'exp2'               : '/assets/explosion_02.png',
            'exp3'               : '/assets/explosion_03.png',
            'star_small'         : '/assets/star_small.png',
            'star_large'         : '/assets/star_large.png',
            'terrain_floor'      : '/assets/terrain_floor_01.png',
            'terrain_ceil'       : '/assets/terrain_ceiling_01.png',
            'ui_speed'           : '/assets/ui_power_speed.png',
            'ui_missile'         : '/assets/ui_power_missile.png',
            'ui_double'          : '/assets/ui_power_double.png',
            'ui_laser'           : '/assets/ui_power_laser.png',
            'ui_option'          : '/assets/ui_power_option.png',
            'ui_fireball'        : '/assets/ui_power_fireball.png',
            'wave_fire'          : '/assets/wave_fire.png',
        };
        // Folder-based parallax environments
        const _pxFiles = {
            desert: ['desert_sky','desert_moon','desert_mountain','desert_cloud','desert_dunemid','desert_dunefrontt'],
            forest: ['forest_sky','forest_moon','forest_mountain','forest_back','forest_mid','forest_long','forest_short'],
            moon:   ['moon_sky','moon_earth','moon_back','moon_mid','moon_front','moon_floor'],
            skies:  ['Sky_sky','sky_moon','Sky_back_mountain','sky_clouds','Sky_cloud_single',
                     'Sky_front_cloud','sky_cloud_floor','sky_cloud_floor_2','sky_front_mountain'],
        };
        for (const [env, files] of Object.entries(_pxFiles)) {
            files.forEach((f, i) => {
                list[`px_${env}_${i}`] = `/assets/parallax/${env}/${f}.png`;
            });
        }
        // Animated bomber frames — fly (_01…_NN) and explosion (_e1…_eN)
        for (let v = 1; v <= 8; v++) {
            const vs = String(v).padStart(2, '0');
            const fc = BOMBER_FRAME_COUNTS[v];
            for (let f = 1; f <= fc.fly; f++) {
                const fs = String(f).padStart(2, '0');
                list[`bomber_${vs}_fly_${fs}`] = `/assets/bosses/enemy_bomber_${vs}_${fs}.png`;
            }
            for (let f = 1; f <= fc.exp; f++) {
                list[`bomber_${vs}_exp_${f}`] = `/assets/bosses/enemy_bomber_${vs}_e${f}.png`;
            }
        }
        for (const [key, src] of Object.entries(list)) this.load(key, src);
    }
}

// ─────────────────────────────────────────────
// INPUT MANAGER
// ─────────────────────────────────────────────
class InputManager {
    constructor(canvas) {
        this.keys     = {};
        this.prevKeys = {};
        this.btns     = {};
        this.prevBtns = {};
        this.actions  = { moveX:0, moveY:0, fire:false, bomb:false, activatePowerUp:false, pause:false };
        this.prev     = { ...this.actions };
        this._canvas  = canvas;

        // ── Touch state ──────────────────────────────────────
        this._touch = { fire:false, bomb:false, pu:false, pause:false };
        this._joystick = { active:false, id:null, baseX:180, baseY:430, dx:0, dy:0 };
        this._btnTouches = {};   // touchId → action name

        // Button layout in canvas (1024×576) coordinates
        // Left half (x<512) is joystick zone; right half is buttons
        this._touchBtns = {
            fire:  { x:920, y:448, r:58, label:'FIRE', color:'#f50' },
            bomb:  { x:796, y:478, r:40, label:'MSL',  color:'#08f' },
            pu:    { x:780, y:370, r:33, label:'PWR',  color:'#0c0' },
            pause: { x:990, y:30,  r:24, label:'II',   color:'#666' },
        };

        this._isTouchDevice = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;

        window.addEventListener('keydown', e => { this.keys[e.code] = true;  e.preventDefault(); });
        window.addEventListener('keyup',   e => { this.keys[e.code] = false; });

        if (this._isTouchDevice) {
            const o = { passive: false };
            canvas.addEventListener('touchstart',  e => this._onTouchStart(e),  o);
            canvas.addEventListener('touchmove',   e => this._onTouchMove(e),   o);
            canvas.addEventListener('touchend',    e => this._onTouchEnd(e),    o);
            canvas.addEventListener('touchcancel', e => this._onTouchEnd(e),    o);
        }
    }

    // Convert a Touch to canvas-space coordinates
    _toCanvas(t) {
        const r = this._canvas.getBoundingClientRect();
        return {
            x: (t.clientX - r.left) * (CW / r.width),
            y: (t.clientY - r.top)  * (CH / r.height),
        };
    }

    // Return the button name hit at pos, or null
    _hitBtn(pos) {
        for (const [name, b] of Object.entries(this._touchBtns)) {
            if (Math.hypot(pos.x - b.x, pos.y - b.y) <= b.r) return name;
        }
        return null;
    }

    _onTouchStart(e) {
        e.preventDefault();
        for (const t of e.changedTouches) {
            const pos = this._toCanvas(t);
            if (pos.x < CW / 2) {
                // Left half → joystick
                if (!this._joystick.active) {
                    this._joystick.active = true;
                    this._joystick.id     = t.identifier;
                    this._joystick.baseX  = pos.x;
                    this._joystick.baseY  = pos.y;
                    this._joystick.dx     = 0;
                    this._joystick.dy     = 0;
                }
            } else {
                // Right half → buttons
                const name = this._hitBtn(pos) || 'fire';
                this._touch[name] = true;
                this._btnTouches[t.identifier] = name;
            }
        }
    }

    _onTouchMove(e) {
        e.preventDefault();
        for (const t of e.changedTouches) {
            if (this._joystick.active && t.identifier === this._joystick.id) {
                const pos = this._toCanvas(t);
                const R   = 58;
                let dx = pos.x - this._joystick.baseX;
                let dy = pos.y - this._joystick.baseY;
                const len = Math.hypot(dx, dy);
                if (len > R) { dx = dx/len*R; dy = dy/len*R; }
                this._joystick.dx = dx / R;
                this._joystick.dy = dy / R;
            }
        }
    }

    _onTouchEnd(e) {
        e.preventDefault();
        for (const t of e.changedTouches) {
            if (this._joystick.active && t.identifier === this._joystick.id) {
                this._joystick.active = false;
                this._joystick.dx     = 0;
                this._joystick.dy     = 0;
            }
            const name = this._btnTouches[t.identifier];
            if (name) { this._touch[name] = false; delete this._btnTouches[t.identifier]; }
        }
    }

    // Draw virtual controls onto the game canvas — call at end of every draw pass
    drawTouchControls(ctx) {
        if (!this._isTouchDevice) return;
        ctx.save();
        ctx.textBaseline = 'middle';

        // ── Joystick ──────────────────────────────────────────
        const j   = this._joystick;
        const bx  = j.baseX;
        const by  = j.baseY;
        const R   = 58;

        // Outer ring
        ctx.globalAlpha = j.active ? 0.45 : 0.25;
        ctx.strokeStyle = '#fff';
        ctx.lineWidth   = 2.5;
        ctx.beginPath(); ctx.arc(bx, by, R, 0, Math.PI*2); ctx.stroke();
        // Cross-hair guides
        ctx.globalAlpha = j.active ? 0.25 : 0.12;
        ctx.lineWidth   = 1;
        ctx.beginPath();
        ctx.moveTo(bx - R, by); ctx.lineTo(bx + R, by);
        ctx.moveTo(bx, by - R); ctx.lineTo(bx, by + R);
        ctx.stroke();
        // Knob
        const kx = bx + j.dx * R;
        const ky = by + j.dy * R;
        ctx.globalAlpha = j.active ? 0.70 : 0.30;
        ctx.fillStyle   = '#fff';
        ctx.beginPath(); ctx.arc(kx, ky, 26, 0, Math.PI*2); ctx.fill();
        // Knob border
        ctx.globalAlpha = j.active ? 0.90 : 0.40;
        ctx.strokeStyle = '#adf';
        ctx.lineWidth   = 2;
        ctx.beginPath(); ctx.arc(kx, ky, 26, 0, Math.PI*2); ctx.stroke();

        // ── Action buttons ────────────────────────────────────
        for (const [name, b] of Object.entries(this._touchBtns)) {
            const pressed = this._touch[name];
            // Fill
            ctx.globalAlpha = pressed ? 0.80 : 0.38;
            ctx.fillStyle   = b.color;
            ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI*2); ctx.fill();
            // Border
            ctx.globalAlpha = pressed ? 1.00 : 0.55;
            ctx.strokeStyle = '#fff';
            ctx.lineWidth   = pressed ? 2.5 : 1.5;
            ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI*2); ctx.stroke();
            // Label
            ctx.globalAlpha = pressed ? 1.00 : 0.75;
            ctx.fillStyle   = '#fff';
            ctx.font        = `bold ${Math.round(b.r * 0.46)}px monospace`;
            ctx.textAlign   = 'center';
            ctx.fillText(b.label, b.x, b.y);
        }

        ctx.globalAlpha  = 1;
        ctx.textBaseline = 'alphabetic';
        ctx.restore();
    }

    // true only on the frame the raw key was first pressed
    justKey(code)   { return !!this.keys[code] && !this.prevKeys[code]; }
    // true only on the frame gamepad button idx was first pressed
    justButton(idx) { return !!this.btns[idx]  && !this.prevBtns[idx]; }

    update() {
        this.prevKeys = { ...this.keys };
        this.prevBtns = { ...this.btns };
        this.prev     = { ...this.actions };
        let mx=0, my=0, fire=false, bomb=false, pu=false, pause=false;

        // Keyboard
        if (this.keys['ArrowLeft']  || this.keys['KeyA']) mx -= 1;
        if (this.keys['ArrowRight'] || this.keys['KeyD']) mx += 1;
        if (this.keys['ArrowUp']    || this.keys['KeyW']) my -= 1;
        if (this.keys['ArrowDown']  || this.keys['KeyS']) my += 1;
        if (this.keys['Space'])                                     fire  = true;
        if (this.keys['ControlLeft'] || this.keys['ControlRight'])  bomb  = true;
        if (this.keys['ShiftLeft']   || this.keys['ShiftRight'])    pu    = true;
        if (this.keys['Enter']       || this.keys['KeyP'])          pause = true;

        // Touch
        if (this._joystick.active) { mx += this._joystick.dx; my += this._joystick.dy; }
        if (this._touch.fire)  fire  = true;
        if (this._touch.bomb)  bomb  = true;
        if (this._touch.pu)    pu    = true;
        if (this._touch.pause) pause = true;

        // Gamepad
        const gpads = navigator.getGamepads ? navigator.getGamepads() : [];
        this.btns = {};
        for (const gp of gpads) {
            if (!gp) continue;
            gp.buttons.forEach((b, i) => { if (b.pressed) this.btns[i] = true; });
            const DZ = 0.15;
            const ax = gp.axes[0], ay = gp.axes[1];
            if (Math.abs(ax) > DZ) mx = ax;
            if (Math.abs(ay) > DZ) my = ay;
            if (gp.axes[6] !== undefined) {
                if (gp.axes[6] < -0.5) mx -= 1;
                if (gp.axes[6] >  0.5) mx += 1;
                if (gp.axes[7] < -0.5) my -= 1;
                if (gp.axes[7] >  0.5) my += 1;
            }
            if (gp.buttons[12]?.pressed) my -= 1;
            if (gp.buttons[13]?.pressed) my += 1;
            if (gp.buttons[14]?.pressed) mx -= 1;
            if (gp.buttons[15]?.pressed) mx += 1;
            if (gp.buttons[0]?.pressed) fire  = true;
            if (gp.buttons[1]?.pressed) bomb  = true;
            if (gp.buttons[2]?.pressed) pu    = true;
            if (gp.buttons[9]?.pressed) pause = true;
            break;
        }

        mx = Math.max(-1, Math.min(1, mx));
        my = Math.max(-1, Math.min(1, my));
        this.actions = { moveX:mx, moveY:my, fire, bomb, activatePowerUp:pu, pause };
    }

    justPressed(a)   { return  this.actions[a] && !this.prev[a]; }
    justMovedLeft()  { return  this.actions.moveX < -0.5 && this.prev.moveX >= -0.5; }
    justMovedRight() { return  this.actions.moveX >  0.5 && this.prev.moveX <=  0.5; }
    justMovedUp()    { return  this.actions.moveY < -0.5 && this.prev.moveY >= -0.5; }
    justMovedDown()  { return  this.actions.moveY >  0.5 && this.prev.moveY <=  0.5; }
}

// ─────────────────────────────────────────────
// PARTICLES
// ─────────────────────────────────────────────
class Particle {
    constructor(x, y, vx, vy, color, life, r) {
        this.x=x; this.y=y; this.vx=vx; this.vy=vy;
        this.color=color; this.life=life; this.maxLife=life; this.r=r||3;
    }
    update() { this.x+=this.vx; this.y+=this.vy; this.vx*=0.93; this.vy*=0.93; this.life--; }
    draw(ctx) {
        const a = this.life / this.maxLife;
        ctx.globalAlpha = a;
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.arc(this.x, this.y, Math.max(0.5, this.r * a), 0, Math.PI*2);
        ctx.fill();
        ctx.globalAlpha = 1;
    }
    get dead() { return this.life <= 0; }
}

class ParticleSystem {
    constructor() { this.list = []; }
    explode(x, y, color, n=16, speed=4) {
        for (let i=0;i<n;i++) {
            const ang = rand(0, Math.PI*2), sp = rand(0.5, speed);
            this.list.push(new Particle(x,y, Math.cos(ang)*sp, Math.sin(ang)*sp, color, randInt(18,38), rand(1.5,4)));
        }
    }
    update() { this.list = this.list.filter(p=>{ p.update(); return !p.dead; }); }
    draw(ctx) { this.list.forEach(p=>p.draw(ctx)); }
}

// ─────────────────────────────────────────────
// PARALLAX BACKGROUND
// ─────────────────────────────────────────────
// Two source types:
//   bg_   — 1024×576 3-layer themed images  (space, jungle, egipt…)
//   px_   — high-res folder images           (desert, forest, moon, skies)
//
// ParallaxLayer renders each image scaled to canvas height, tiled horizontally.
// A while-loop ensures coverage even when the scaled width < CW.

// bg_ layer speeds
const _BG_SPEEDS = { far: 0.18, mid: 0.45, nebula: 0.80 };

// Folder-based environment definitions — layers ordered back→front
const PARALLAX_ENVS = {
    desert: [
        { key: 'px_desert_0', speed: 0.00 },  // desert_sky
        { key: 'px_desert_1', speed: 0.03 },  // desert_moon
        { key: 'px_desert_2', speed: 0.12 },  // desert_mountain
        { key: 'px_desert_3', speed: 0.28 },  // desert_cloud
        { key: 'px_desert_4', speed: 0.52 },  // desert_dunemid
        { key: 'px_desert_5', speed: 0.82 },  // desert_dunefrontt
    ],
    forest: [
        { key: 'px_forest_0', speed: 0.00 },  // forest_sky
        { key: 'px_forest_1', speed: 0.03 },  // forest_moon
        { key: 'px_forest_2', speed: 0.12 },  // forest_mountain
        { key: 'px_forest_3', speed: 0.22 },  // forest_back
        { key: 'px_forest_4', speed: 0.40 },  // forest_mid
        { key: 'px_forest_5', speed: 0.62 },  // forest_long
        { key: 'px_forest_6', speed: 0.86 },  // forest_short
    ],
    moon: [
        { key: 'px_moon_0', speed: 0.00 },    // moon_sky
        { key: 'px_moon_1', speed: 0.03 },    // moon_earth
        { key: 'px_moon_2', speed: 0.18 },    // moon_back
        { key: 'px_moon_3', speed: 0.42 },    // moon_mid
        { key: 'px_moon_4', speed: 0.68 },    // moon_front
        { key: 'px_moon_5', speed: 0.90 },    // moon_floor
    ],
    skies: [
        { key: 'px_skies_0', speed: 0.00 },   // Sky_sky
        { key: 'px_skies_1', speed: 0.03 },   // sky_moon
        { key: 'px_skies_2', speed: 0.12 },   // Sky_back_mountain
        { key: 'px_skies_3', speed: 0.25 },   // sky_clouds
        { key: 'px_skies_4', speed: 0.38 },   // Sky_cloud_single
        { key: 'px_skies_5', speed: 0.52 },   // Sky_front_cloud
        { key: 'px_skies_6', speed: 0.66 },   // sky_cloud_floor
        { key: 'px_skies_7', speed: 0.80 },   // sky_cloud_floor_2
        { key: 'px_skies_8', speed: 0.95 },   // sky_front_mountain
    ],
};

// All themes available in the title preview
const ALL_PREVIEW_THEMES = ['skies', 'forest', 'desert', 'moon'];

class ParallaxLayer {
    constructor(key, speed) {
        this.key     = key;
        this.speed   = speed;
        this.scrollX = 0;
        this._drawW  = 0;   // computed on first draw from img.naturalWidth/Height
    }

    update(baseSpeed) {
        this.scrollX -= this.speed * baseSpeed;
        const w = this._drawW || CW;
        if (this.scrollX <= -w) this.scrollX += w;
    }

    draw(ctx) {
        const img = window._gameAssets && window._gameAssets.get(this.key);
        if (!img) return;
        // Scale to canvas height, maintain aspect ratio
        const dw = img.naturalWidth * (CH / img.naturalHeight);
        if (dw !== this._drawW) this._drawW = dw;
        // Tile enough copies to always fill the canvas width
        let x = this.scrollX;
        while (x > 0) x -= dw;          // ensure we start at or left of x=0
        while (x < CW) {
            ctx.drawImage(img, x, 0, dw, CH);
            x += dw;
        }
    }
}

class ParallaxBackground {
    constructor(theme) {
        this.theme      = theme || STAGE_THEMES[0];
        this.layers     = this._build(this.theme);
        this.nextTheme  = null;
        this.nextLayers = null;
        this.fadeAlpha  = 0;
        this.fading     = false;
    }

    _build(theme) {
        const env = PARALLAX_ENVS[theme];
        if (env) {
            // Folder-based multi-layer environment
            return env.map(l => new ParallaxLayer(l.key, l.speed));
        }
        // bg_ three-layer theme
        return ['far', 'mid', 'nebula'].map(s =>
            new ParallaxLayer(`bg_${theme}_${s}`, _BG_SPEEDS[s]));
    }

    setTheme(theme) {
        if (theme === this.theme && !this.fading) return;
        this.nextTheme  = theme;
        this.nextLayers = this._build(theme);
        this.fadeAlpha  = 0;
        this.fading     = true;
    }

    update(baseSpeed = 1) {
        this.layers.forEach(l => l.update(baseSpeed));
        if (this.fading) {
            this.nextLayers.forEach(l => l.update(baseSpeed));
            this.fadeAlpha = Math.min(1, this.fadeAlpha + 0.018);
            if (this.fadeAlpha >= 1) {
                this.theme      = this.nextTheme;
                this.layers     = this.nextLayers;
                this.nextTheme  = null;
                this.nextLayers = null;
                this.fading     = false;
            }
        }
    }

    draw(ctx) {
        ctx.save();
        ctx.globalAlpha = this.fading ? 1 - this.fadeAlpha : 1;
        this.layers.forEach(l => l.draw(ctx));
        if (this.fading && this.nextLayers) {
            ctx.globalAlpha = this.fadeAlpha;
            this.nextLayers.forEach(l => l.draw(ctx));
        }
        ctx.restore();
    }
}

// ─────────────────────────────────────────────
// TERRAIN
// ─────────────────────────────────────────────
class TerrainManager {
    constructor() {
        this.scrollX   = 0;
        this.speed     = 2 * DIFF_SCALE;
        this.segW      = 40;
        this.totalSegs = 500;
        this._build();
    }

    _build() {
        this.floor = []; this.ceil = [];
        let fy=CH-70, cy=50, fn=0, cn=0;
        for (let i=0; i<=this.totalSegs; i++) {
            fn += rand(-4,4); fn = Math.max(-50, Math.min(50,fn));
            cn += rand(-3,3); cn = Math.max(-25, Math.min(25,cn));
            let fe=0, ce=0;
            // Narrow corridor section around 40-60%
            const p = i / this.totalSegs;
            if (p>0.40 && p<0.55) {
                const s = Math.sin((p-0.40)/0.15 * Math.PI);
                fe = s * 50; ce = s * 40;
            }
            this.floor.push({ x: i*this.segW, y: Math.max(CH-130, Math.min(CH-40, fy+fn+fe)) });
            this.ceil.push({  x: i*this.segW, y: Math.max(20,      Math.min(90,    cy+cn+ce)) });
        }
        this.levelLen = this.totalSegs * this.segW;
    }

    _sampleY(arr, worldX) {
        const i = Math.floor(worldX / this.segW);
        if (i < 0 || i >= arr.length-1) return arr[Math.max(0, Math.min(arr.length-1,i))].y;
        const t = (worldX % this.segW) / this.segW;
        return arr[i].y + (arr[i+1].y - arr[i].y) * t;
    }

    floorY(worldX) { return this._sampleY(this.floor, worldX); }
    ceilY (worldX) { return this._sampleY(this.ceil,  worldX); }

    screenFloorY(screenX) { return this.floorY(screenX + this.scrollX); }
    screenCeilY (screenX) { return this.ceilY (screenX + this.scrollX); }

    hitsTerrain(x, y) {
        const wx = x + this.scrollX;
        return y >= this.floorY(wx) || y <= this.ceilY(wx);
    }

    update() { this.scrollX += this.speed; }

    get progress() { return Math.min(1, this.scrollX / (this.levelLen - CW)); }

    draw(ctx) {
        const si = Math.floor(this.scrollX / this.segW);
        const n  = Math.ceil(CW / this.segW) + 2;

        const drawStrip = (pts, isFloor) => {
            ctx.beginPath();
            let first = true;
            for (let i=si; i<=si+n; i++) {
                if (i<0||i>=pts.length) continue;
                const sx = pts[i].x - this.scrollX;
                if (first) { ctx.moveTo(sx, pts[i].y); first=false; }
                else        ctx.lineTo(sx, pts[i].y);
            }
            if (isFloor) { ctx.lineTo(CW+10, CH); ctx.lineTo(-10, CH); }
            else          { ctx.lineTo(CW+10, 0);  ctx.lineTo(-10, 0); }
            ctx.closePath();
        };

        // Floor
        ctx.fillStyle = '#0d2b0d';
        drawStrip(this.floor, true);
        ctx.fill();
        ctx.strokeStyle = '#1a5e1a'; ctx.lineWidth = 2;
        drawStrip(this.floor, true); ctx.stroke();

        // Ceiling
        ctx.fillStyle = '#0d1a2b';
        drawStrip(this.ceil, false);
        ctx.fill();
        ctx.strokeStyle = '#1a3a6e'; ctx.lineWidth = 2;
        drawStrip(this.ceil, false); ctx.stroke();
    }
}

// ─────────────────────────────────────────────
// PROJECTILE
// ─────────────────────────────────────────────
class Projectile {
    constructor(x, y, vx, vy, isPlayer, type) {
        this.x=x; this.y=y; this.vx=vx; this.vy=vy;
        this.isPlayer=isPlayer; this.type=type||'bullet';
        this.dead=false;
        if (type==='laser')              { this.w=36; this.h=5;  this.dmg=3; }
        else if (type==='plasma')        { this.w=72; this.h=10; this.dmg=2; }
        else if (type==='wave')          { this.w=36; this.h=10; this.dmg=3; this.waveT=0; }
        else if (type==='double')        { this.w=9;  this.h=4;  this.dmg=1; }
        else if (type==='enemy_laser')   { this.w=30; this.h=5;  this.dmg=2; }
        else if (type==='enemy_plasma')  { this.w=18; this.h=18; this.dmg=3; }
        else if (type==='enemy_bomb')    { this.w=14; this.h=14; this.dmg=4; }
        else                             { this.w=10; this.h=4;  this.dmg=1; }
    }
    get hb() { return {x:this.x-this.w/2,y:this.y-this.h/2,w:this.w,h:this.h}; }
    update() {
        if (this.type==='wave') {
            this.waveT++;
            this.vy = Math.sin(this.waveT * 0.25) * 4;
        }
        this.x+=this.vx; this.y+=this.vy;
        if (this.x<-60||this.x>CW+60||this.y<-60||this.y>CH+60) this.dead=true;
    }
    draw(ctx) {
        if (this.type==='laser') {
            ctx.shadowBlur=10; ctx.shadowColor='#0ff';
            ctx.fillStyle='#0ff';
            ctx.fillRect(this.x-this.w/2, this.y-this.h/2, this.w, this.h);
            ctx.fillStyle='#fff';
            ctx.fillRect(this.x-this.w/2, this.y-1, this.w, 2);
        } else if (this.type==='plasma') {
            const img = window._gameAssets && window._gameAssets.get('plasma_beam');
            if (img) {
                ctx.drawImage(img, this.x-this.w/2, this.y-this.h/2, this.w, this.h);
            } else {
                ctx.shadowBlur=18; ctx.shadowColor='#c0f';
                ctx.fillStyle='#c0f';
                ctx.fillRect(this.x-this.w/2, this.y-this.h/2, this.w, this.h);
                ctx.fillStyle='#fff';
                ctx.fillRect(this.x-this.w/2, this.y-2, this.w, 4);
            }
            ctx.shadowBlur=0;
        } else if (this.type==='wave') {
            const img = window._gameAssets && window._gameAssets.get('wave_fire');
            if (img) {
                ctx.drawImage(img, this.x-this.w/2, this.y-this.h/2, this.w, this.h);
            } else {
                ctx.shadowBlur=14; ctx.shadowColor='#0f8';
                ctx.fillStyle='#0f8';
                ctx.fillRect(this.x-this.w/2, this.y-this.h/2, this.w, this.h);
                ctx.fillStyle='#fff';
                ctx.fillRect(this.x-this.w/2, this.y-2, this.w, 4);
            }
            ctx.shadowBlur=0;
        } else if (this.type==='enemy_laser') {
            ctx.shadowBlur=14; ctx.shadowColor='#f44';
            ctx.fillStyle='#f22';
            ctx.fillRect(this.x-this.w/2, this.y-this.h/2, this.w, this.h);
            ctx.fillStyle='#faa'; ctx.fillRect(this.x-this.w/2, this.y-1, this.w, 2);
            ctx.shadowBlur=0;
        } else if (this.type==='enemy_plasma') {
            ctx.shadowBlur=20; ctx.shadowColor='#f0f';
            ctx.fillStyle='#c0f';
            ctx.beginPath(); ctx.arc(this.x, this.y, this.w/2, 0, Math.PI*2); ctx.fill();
            ctx.fillStyle='rgba(255,255,255,0.8)';
            ctx.beginPath(); ctx.arc(this.x-3, this.y-3, 3, 0, Math.PI*2); ctx.fill();
            ctx.shadowBlur=0;
        } else if (this.type==='enemy_bomb') {
            ctx.shadowBlur=16; ctx.shadowColor='#f80';
            ctx.fillStyle='#640';
            ctx.beginPath(); ctx.arc(this.x, this.y, this.w/2, 0, Math.PI*2); ctx.fill();
            ctx.fillStyle='#f80';
            ctx.beginPath(); ctx.arc(this.x-2, this.y-2, 3, 0, Math.PI*2); ctx.fill();
            ctx.shadowBlur=0;
        } else if (this.isPlayer) {
            ctx.shadowBlur=8; ctx.shadowColor='#ff0';
            ctx.fillStyle='#ff0';
            ctx.fillRect(this.x-this.w/2, this.y-this.h/2, this.w, this.h);
        } else {
            ctx.shadowBlur=6; ctx.shadowColor='#f80';
            ctx.fillStyle='#f80';
            ctx.beginPath(); ctx.arc(this.x,this.y,4,0,Math.PI*2); ctx.fill();
        }
        ctx.shadowBlur=0;
    }
}

// ─────────────────────────────────────────────
// MISSILE
// ─────────────────────────────────────────────
class Missile {
    constructor(x, y, vy=3.5) {
        this.x=x; this.y=y; this.vx=7; this.vy=vy;
        this.dead=false; this.w=12; this.h=5; this.dmg=2;
        this.trail=[]; this.grounded=false;
    }
    get hb() { return {x:this.x-this.w/2,y:this.y-this.h/2,w:this.w,h:this.h}; }
    update(terrain) {
        this.trail.push({x:this.x,y:this.y});
        if (this.trail.length>10) this.trail.shift();
        this.x+=this.vx; this.y+=this.vy;
        if (terrain) {
            if (this.vy > 0) {
                const gy=terrain.screenFloorY(this.x);
                if (this.y>=gy-4) { this.y=gy-4; this.vy=0; this.grounded=true; }
            } else {
                const cy=terrain.screenCeilY(this.x);
                if (this.y<=cy+4) this.dead=true;
            }
        }
        if (this.x>CW+20||this.y>CH||this.y<0) this.dead=true;
    }
    draw(ctx) {
        ctx.lineWidth=2;
        for (let i=0;i<this.trail.length-1;i++) {
            ctx.globalAlpha=(i/this.trail.length)*0.6;
            ctx.strokeStyle='#f84';
            ctx.beginPath(); ctx.moveTo(this.trail[i].x,this.trail[i].y);
            ctx.lineTo(this.trail[i+1].x,this.trail[i+1].y); ctx.stroke();
        }
        ctx.globalAlpha=1; ctx.lineWidth=1;
        ctx.shadowBlur=8; ctx.shadowColor='#f84';
        ctx.fillStyle='#f84';
        ctx.fillRect(this.x-this.w/2,this.y-this.h/2,this.w,this.h);
        ctx.fillStyle='#ff0';
        ctx.fillRect(this.x+this.w/2-4,this.y-1,4,2);
        ctx.shadowBlur=0;
    }
}

// ─────────────────────────────────────────────
// FIREBALL UNIT
// ─────────────────────────────────────────────
class FireballUnit {
    constructor(hist, offset) {
        this.hist=hist; this.offset=offset;
        this.x=0; this.y=0; this.t=0; this.r=9; this.dmg=1;
    }
    get hb() { return {x:this.x-this.r,y:this.y-this.r,w:this.r*2,h:this.r*2}; }
    update() {
        this.t++;
        const i=Math.max(0,this.hist.length-1-this.offset);
        if (this.hist.length>0) { this.x=this.hist[i].x; this.y=this.hist[i].y; }
    }
    draw(ctx) {
        const flicker=0.7+0.3*Math.sin(this.t*0.4);
        ctx.shadowBlur=18; ctx.shadowColor='#f60';
        const g=ctx.createRadialGradient(this.x,this.y,0,this.x,this.y,this.r*1.4);
        g.addColorStop(0,'rgba(255,255,200,0.95)');
        g.addColorStop(0.4,'rgba(255,140,0,0.85)');
        g.addColorStop(1,'rgba(180,0,0,0)');
        ctx.globalAlpha=flicker;
        ctx.fillStyle=g;
        ctx.beginPath(); ctx.arc(this.x,this.y,this.r*1.4,0,Math.PI*2); ctx.fill();
        ctx.globalAlpha=1; ctx.shadowBlur=0;
    }
}

// ─────────────────────────────────────────────
// SHIELD FIREBALL  (? power-up — docked to ship nose)
// ─────────────────────────────────────────────
class ShieldFireball {
    constructor(yOffset) {
        this.yOffset = yOffset;
        this.x = 0; this.y = 0;
        this.r = 10; this.dmg = 1; this.t = 0;
    }
    get hb() { return {x:this.x-this.r, y:this.y-this.r, w:this.r*2, h:this.r*2}; }
    update(player) {
        this.t++;
        this.x = player.x + player.w/2 - 4;
        this.y = player.y + this.yOffset;
    }
    draw(ctx) {
        const flicker = 0.75 + 0.25*Math.sin(this.t*0.35);
        ctx.shadowBlur = 20; ctx.shadowColor = '#f60';
        const g = ctx.createRadialGradient(this.x, this.y, 0, this.x, this.y, this.r*1.5);
        g.addColorStop(0, 'rgba(255,255,210,0.98)');
        g.addColorStop(0.35,'rgba(255,140,0,0.9)');
        g.addColorStop(1,   'rgba(180,0,0,0)');
        ctx.globalAlpha = flicker;
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(this.x, this.y, this.r*1.5, 0, Math.PI*2); ctx.fill();
        ctx.globalAlpha = 1; ctx.shadowBlur = 0;
    }
}

// ─────────────────────────────────────────────
// FULL SHIELD  (F-SHIELD — plasma ring around ship)
// ─────────────────────────────────────────────
class FullShield {
    constructor() {
        this.x=0; this.y=0; this.r=26; this.dmg=2; this.t=0;
    }
    get hb() { return {x:this.x-this.r,y:this.y-this.r,w:this.r*2,h:this.r*2}; }
    update(player) {
        this.t++;
        this.x=player.x; this.y=player.y;
    }
    draw(ctx) {
        const pulse=0.8+0.2*Math.sin(this.t*0.12);
        ctx.save();
        // Outer glow ring
        ctx.shadowBlur=28; ctx.shadowColor='#b04fff';
        ctx.strokeStyle=`rgba(180,80,255,${0.85*pulse})`;
        ctx.lineWidth=3;
        ctx.beginPath(); ctx.arc(this.x,this.y,this.r,0,Math.PI*2); ctx.stroke();
        // Inner plasma fill
        const g=ctx.createRadialGradient(this.x,this.y,0,this.x,this.y,this.r);
        g.addColorStop(0,   `rgba(100,30,200,0)`);
        g.addColorStop(0.65,`rgba(100,30,200,0)`);
        g.addColorStop(0.82,`rgba(160,60,255,${0.18*pulse})`);
        g.addColorStop(1,   `rgba(220,140,255,${0.55*pulse})`);
        ctx.fillStyle=g;
        ctx.beginPath(); ctx.arc(this.x,this.y,this.r,0,Math.PI*2); ctx.fill();
        // Rotating sparks
        for(let i=0;i<6;i++){
            const a=this.t*0.07+(i/6)*Math.PI*2;
            ctx.fillStyle='#df9fff'; ctx.globalAlpha=0.85*pulse;
            ctx.beginPath(); ctx.arc(this.x+Math.cos(a)*this.r,this.y+Math.sin(a)*this.r,2.5,0,Math.PI*2); ctx.fill();
        }
        ctx.globalAlpha=1; ctx.shadowBlur=0; ctx.lineWidth=1;
        ctx.restore();
    }
}

// ─────────────────────────────────────────────
// ENERGY PICKUP
// ─────────────────────────────────────────────
class EnergyPickup {
    constructor(x, y) {
        this.x=x; this.y=y; this.vx=-2.5; this.vy=rand(-0.5,0.5);
        this.w=16; this.h=12; this.dead=false; this.t=0;
        this.restoreAmount=20;
    }
    get hb() { return {x:this.x-this.w/2,y:this.y-this.h/2,w:this.w,h:this.h}; }
    update(terrain, player) {
        this.t++;
        if (player && !player.dead) {
            const shipRadius = Math.max(player.w, player.h) / 2;
            const dx = player.x - this.x, dy = player.y - this.y;
            const dist = Math.sqrt(dx*dx + dy*dy);
            if (dist < shipRadius * 3 && dist > 0) {
                const pull = 0.35 * (1 - dist / (shipRadius * 3));
                this.vx += (dx / dist) * pull;
                this.vy += (dy / dist) * pull;
            }
        }
        const spd = Math.sqrt(this.vx*this.vx + this.vy*this.vy);
        if (spd > 9) { this.vx = this.vx/spd*9; this.vy = this.vy/spd*9; }
        this.x += this.vx; this.y += this.vy;
        if (terrain) {
            const fy = terrain.screenFloorY(this.x), cy = terrain.screenCeilY(this.x);
            if (this.y + this.h/2 >= fy) { this.y = fy - this.h/2; this.vy = -Math.abs(this.vy) * 0.65; }
            if (this.y - this.h/2 <= cy) { this.y = cy + this.h/2; this.vy =  Math.abs(this.vy) * 0.65; }
        }
        if (this.x < -20) this.dead = true;
    }
    draw(ctx) {
        const pulse = 0.7 + 0.3 * Math.sin(this.t * 0.15);
        ctx.shadowBlur = 12 * pulse; ctx.shadowColor = '#0f8';
        ctx.fillStyle = '#060';
        ctx.fillRect(this.x-this.w/2, this.y-this.h/2, this.w, this.h);
        ctx.fillStyle = '#0f8';
        ctx.fillRect(this.x-this.w/2+2, this.y-this.h/2+2, this.w-4, this.h-4);
        ctx.fillStyle = '#fff'; ctx.font = 'bold 8px monospace';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('E', this.x, this.y);
        ctx.shadowBlur = 0; ctx.textBaseline = 'alphabetic';
    }
}

// ─────────────────────────────────────────────
// OPTION UNIT
// ─────────────────────────────────────────────
class OptionUnit {
    constructor(hist, offset) {
        this.hist=hist; this.offset=offset;
        this.x=0; this.y=0; this.t=0;
    }
    update() {
        this.t++;
        const i=Math.max(0,this.hist.length-1-this.offset);
        if (this.hist.length>0) { this.x=this.hist[i].x; this.y=this.hist[i].y; }
    }
    draw(ctx) {
        ctx.shadowBlur=14; ctx.shadowColor='#0af';
        // Outer ring
        ctx.strokeStyle='#0af'; ctx.lineWidth=2;
        ctx.beginPath(); ctx.arc(this.x,this.y,13,0,Math.PI*2); ctx.stroke();
        // Core
        const g=ctx.createRadialGradient(this.x,this.y,0,this.x,this.y,8);
        g.addColorStop(0,'rgba(200,240,255,0.9)');
        g.addColorStop(1,'rgba(0,160,255,0.5)');
        ctx.fillStyle=g;
        ctx.beginPath(); ctx.arc(this.x,this.y,8,0,Math.PI*2); ctx.fill();
        // Sparks
        for (let i=0;i<4;i++) {
            const a=this.t*0.06+(i/4)*Math.PI*2;
            ctx.fillStyle='#0ff'; ctx.globalAlpha=0.9;
            ctx.beginPath(); ctx.arc(this.x+Math.cos(a)*14,this.y+Math.sin(a)*14,2,0,Math.PI*2); ctx.fill();
        }
        ctx.globalAlpha=1; ctx.shadowBlur=0; ctx.lineWidth=1;
    }
    shoot(weapon, doubleLevel=1) {
        const bullets=[];
        if (weapon==='laser') {
            bullets.push(new Projectile(this.x+20,this.y,18,0,true,'laser'));
        } else if (weapon==='plasma') {
            bullets.push(new Projectile(this.x+20,this.y,6,0,true,'plasma'));
        } else if (weapon==='double') {
            const ox=this.x+10;
            const c=Math.cos(33*Math.PI/180), s=Math.sin(33*Math.PI/180);
            if(doubleLevel===1){
                bullets.push(new Projectile(ox,this.y-4,14,0,true,'bullet'));
                bullets.push(new Projectile(ox,this.y+4,14,0,true,'double'));
            } else if(doubleLevel===2){
                bullets.push(new Projectile(ox,this.y-4,14*c,14*s,true,'double'));
                bullets.push(new Projectile(ox,this.y+4,14*c,14*s,true,'double'));
            } else if(doubleLevel===3){
                bullets.push(new Projectile(ox,this.y-6,14,0,true,'double'));
                bullets.push(new Projectile(ox,this.y,  14,0,true,'bullet'));
                bullets.push(new Projectile(ox,this.y+6,14,0,true,'double'));
            } else if(doubleLevel===4){
                bullets.push(new Projectile(ox,this.y,18,0,true,'wave'));
            } else {
                bullets.push(new Projectile(ox,this.y,14*c,-14*s,true,'double'));
                bullets.push(new Projectile(ox,this.y,14,  0,    true,'bullet'));
                bullets.push(new Projectile(ox,this.y,14*c, 14*s,true,'double'));
            }
        } else {
            bullets.push(new Projectile(this.x+10,this.y,14,0,true,'bullet'));
        }
        return bullets;
    }
}

// ─────────────────────────────────────────────
// POWER CAPSULE
// ─────────────────────────────────────────────
class PowerCapsule {
    constructor(x, y) {
        this.x=x; this.y=y; this.vx=-2.5; this.vy=rand(-0.5,0.5);
        this.w=16; this.h=12; this.dead=false; this.t=0;
    }
    get hb() { return {x:this.x-this.w/2,y:this.y-this.h/2,w:this.w,h:this.h}; }
    update(terrain, player) {
        this.t++;

        // Attract toward player when within 3× ship radius
        if (player && !player.dead) {
            const shipRadius = Math.max(player.w, player.h) / 2;
            const dx = player.x - this.x, dy = player.y - this.y;
            const dist = Math.sqrt(dx*dx + dy*dy);
            if (dist < shipRadius * 3 && dist > 0) {
                const pull = 0.35 * (1 - dist / (shipRadius * 3));
                this.vx += (dx / dist) * pull;
                this.vy += (dy / dist) * pull;
            }
        }

        // Cap speed
        const spd = Math.sqrt(this.vx*this.vx + this.vy*this.vy);
        if (spd > 9) { this.vx = this.vx/spd*9; this.vy = this.vy/spd*9; }

        this.x += this.vx; this.y += this.vy;

        // Bounce off terrain floor/ceiling
        if (terrain) {
            const fy = terrain.screenFloorY(this.x);
            const cy = terrain.screenCeilY(this.x);
            if (this.y + this.h/2 >= fy) {
                this.y = fy - this.h/2;
                this.vy = -Math.abs(this.vy) * 0.65;
            }
            if (this.y - this.h/2 <= cy) {
                this.y = cy + this.h/2;
                this.vy = Math.abs(this.vy) * 0.65;
            }
        }

        if (this.x < -20) this.dead = true;
    }
    draw(ctx) {
        const pulse=0.7+0.3*Math.sin(this.t*0.15);
        ctx.shadowBlur=12*pulse; ctx.shadowColor='#f00';
        ctx.fillStyle='#900';
        ctx.fillRect(this.x-this.w/2,this.y-this.h/2,this.w,this.h);
        ctx.fillStyle='#f00';
        ctx.fillRect(this.x-this.w/2+2,this.y-this.h/2+2,this.w-4,this.h-4);
        ctx.fillStyle='#fff'; ctx.font='bold 8px monospace';
        ctx.textAlign='center'; ctx.textBaseline='middle';
        ctx.fillText('P',this.x,this.y);
        ctx.shadowBlur=0; ctx.textBaseline='alphabetic';
    }
}

// ─────────────────────────────────────────────
// ENEMY BASE
// ─────────────────────────────────────────────
class Enemy {
    constructor(x, y, type) {
        this.x=x; this.y=y; this.type=type;
        this.hp=1; this.maxHp=1; this.score=100;
        this.dead=false; this.bullets=[];
        this.fireTimer=0; this.fireRate=120;
        this.w=24; this.h=16;
    }
    get hb() { return {x:this.x-this.w/2,y:this.y-this.h/2,w:this.w,h:this.h}; }
    takeDmg(d) { this.hp-=d; if(this.hp<=0){this.hp=0;this.dead=true;return true;} return false; }
    aim(tx,ty,spd) {
        const dx=tx-this.x, dy=ty-this.y, l=Math.sqrt(dx*dx+dy*dy)||1;
        return new Projectile(this.x,this.y,(dx/l)*spd,(dy/l)*spd,false,'enemy');
    }
    updateBullets() {
        this.bullets=this.bullets.filter(b=>{b.update();return !b.dead;});
    }
    drawBullets(ctx) { this.bullets.forEach(b=>b.draw(ctx)); }
    dropCapsule() { return Math.random()<0.15; }
    dropEnergy()  { return Math.random()<0.35; }
}

// Fighter
class Fighter extends Enemy {
    constructor(x, y) {
        super(x,y,'fighter'); this.w=26;this.h=18;this.hp=1;this.maxHp=1;
        this.vx=-3*DIFF_SCALE; this.fireRate=randInt(80,160)/DIFF_SCALE; this.score=100;
    }
    update(px,py) {
        this.x+=this.vx; this.fireTimer++;
        if(this.fireTimer>=this.fireRate){this.fireTimer=0;this.bullets.push(this.aim(px,py,3.5*DIFF_SCALE));}
        if(this.x<-40) this.dead=true;
        this.updateBullets();
    }
    draw(ctx) {
        this.drawBullets(ctx);
        ctx.save(); ctx.translate(this.x,this.y);
        ctx.shadowBlur=8; ctx.shadowColor='#c00';
        ctx.fillStyle='#900';
        ctx.beginPath();
        ctx.moveTo(-this.w/2,0); ctx.lineTo(this.w/2,-this.h/2);
        ctx.lineTo(this.w/4,0);  ctx.lineTo(this.w/2,this.h/2);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle='#f44'; ctx.beginPath(); ctx.arc(0,0,4,0,Math.PI*2); ctx.fill();
        ctx.shadowBlur=0; ctx.restore();
    }
}

// Wave enemy – sinusoidal path
class WaveEnemy extends Enemy {
    constructor(x, y, offset) {
        super(x,y,'wave'); this.w=22;this.h=14;this.hp=1;this.maxHp=1;
        this.vx=-2.5*DIFF_SCALE; this.baseY=y; this.wt=offset||0; this.fireRate=200/DIFF_SCALE; this.score=150;
    }
    update(px,py) {
        this.x+=this.vx; this.wt+=0.05;
        this.y=this.baseY+Math.sin(this.wt)*65;
        this.fireTimer++;
        if(this.fireTimer>=this.fireRate){this.fireTimer=0;this.bullets.push(this.aim(px,py,3*DIFF_SCALE));}
        if(this.x<-40) this.dead=true;
        this.updateBullets();
    }
    draw(ctx) {
        this.drawBullets(ctx);
        ctx.save(); ctx.translate(this.x,this.y);
        ctx.shadowBlur=8; ctx.shadowColor='#80f';
        ctx.fillStyle='#60a';
        ctx.beginPath();
        ctx.moveTo(0,-this.h/2); ctx.lineTo(this.w/2,0);
        ctx.lineTo(0,this.h/2);  ctx.lineTo(-this.w/2,0);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle='#c8f'; ctx.beginPath(); ctx.arc(0,0,3,0,Math.PI*2); ctx.fill();
        ctx.shadowBlur=0; ctx.restore();
    }
}

// Diver – dives toward player
class Diver extends Enemy {
    constructor(x, y) {
        super(x,y,'diver'); this.w=20;this.h=20;this.hp=2;this.maxHp=2;
        this.vx=-1.5; this.vy=0; this.phase=0; this.score=200;
        this.fireRate=999;
    }
    update(px,py) {
        if(this.phase===0){
            this.x+=this.vx;
            if(this.x<px+80){this.phase=1;}
        } else {
            const dx=px-this.x, dy=py-this.y, l=Math.sqrt(dx*dx+dy*dy)||1;
            this.vx+=(dx/l)*0.25; this.vy+=(dy/l)*0.25;
            const spd=Math.sqrt(this.vx*this.vx+this.vy*this.vy);
            const maxSpd=5*DIFF_SCALE;
            if(spd>maxSpd){this.vx=this.vx/spd*maxSpd;this.vy=this.vy/spd*maxSpd;}
            this.x+=this.vx; this.y+=this.vy;
        }
        if(this.x<-40) this.dead=true;
        this.updateBullets();
    }
    draw(ctx) {
        this.drawBullets(ctx);
        ctx.save(); ctx.translate(this.x,this.y);
        const a=Math.atan2(this.vy,this.vx);
        ctx.rotate(a);
        ctx.shadowBlur=8; ctx.shadowColor='#0f8';
        ctx.fillStyle='#060';
        ctx.beginPath();
        ctx.moveTo(this.w/2,0); ctx.lineTo(-this.w/2,-this.h/2); ctx.lineTo(-this.w/2,this.h/2);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle='#0f4'; ctx.beginPath(); ctx.arc(0,0,4,0,Math.PI*2); ctx.fill();
        ctx.shadowBlur=0; ctx.restore();
    }
}

// Ground turret
class Turret extends Enemy {
    constructor(x, y) {
        super(x,y,'turret'); this.w=22;this.h=22;this.hp=3;this.maxHp=3;
        this.aimAngle=0; this.fireRate=75/DIFF_SCALE; this.score=250;
        this.vx=0;
    }
    update(px,py,scrollSpd) {
        this.x-=scrollSpd;
        this.aimAngle=Math.atan2(py-this.y,px-this.x);
        this.fireTimer++;
        if(this.fireTimer>=this.fireRate){
            this.fireTimer=0;
            this.bullets.push(new Projectile(this.x,this.y,Math.cos(this.aimAngle)*4*DIFF_SCALE,Math.sin(this.aimAngle)*4*DIFF_SCALE,false,'enemy'));
        }
        if(this.x<-40) this.dead=true;
        this.updateBullets();
    }
    draw(ctx) {
        this.drawBullets(ctx);
        ctx.save(); ctx.translate(this.x,this.y);
        ctx.shadowBlur=6; ctx.shadowColor='#fa0';
        ctx.fillStyle='#530'; ctx.fillRect(-11,-5,22,16);
        ctx.save(); ctx.rotate(this.aimAngle);
        ctx.fillStyle='#fa0'; ctx.fillRect(0,-3,18,6); ctx.restore();
        ctx.fillStyle='#a60'; ctx.beginPath(); ctx.arc(0,0,9,0,Math.PI*2); ctx.fill();
        const hpFrac=this.hp/this.maxHp;
        ctx.fillStyle='#300'; ctx.fillRect(-9,8,18,4);
        ctx.fillStyle=hpFrac>0.5?'#0f0':'#f80';
        ctx.fillRect(-9,8,18*hpFrac,4);
        ctx.shadowBlur=0; ctx.restore();
    }
}

// Heavy enemy
class Heavy extends Enemy {
    constructor(x,y) {
        super(x,y,'heavy'); this.w=36;this.h=26;this.hp=5;this.maxHp=5;
        this.vx=-1.5*DIFF_SCALE; this.fireRate=50/DIFF_SCALE; this.score=400;
    }
    update(px,py) {
        this.x+=this.vx; this.fireTimer++;
        if(this.fireTimer>=this.fireRate){
            this.fireTimer=0;
            for(let i=-1;i<=1;i++) this.bullets.push(this.aim(px,py+i*40,3*DIFF_SCALE));
        }
        if(this.x<-60) this.dead=true;
        this.updateBullets();
    }
    draw(ctx) {
        this.drawBullets(ctx);
        ctx.save(); ctx.translate(this.x,this.y);
        ctx.shadowBlur=10; ctx.shadowColor='#f00';
        ctx.fillStyle='#400';
        ctx.fillRect(-this.w/2,-this.h/2,this.w,this.h);
        ctx.fillStyle='#800';
        ctx.fillRect(-this.w/2+4,-this.h/2+4,this.w-8,this.h-8);
        ctx.fillStyle='#f44'; ctx.beginPath(); ctx.arc(0,0,7,0,Math.PI*2); ctx.fill();
        const hpFrac=this.hp/this.maxHp;
        ctx.fillStyle='#300'; ctx.fillRect(-14,this.h/2+2,28,5);
        ctx.fillStyle=hpFrac>0.5?'#0f0':'#f80';
        ctx.fillRect(-14,this.h/2+2,28*hpFrac,5);
        ctx.shadowBlur=0; ctx.restore();
    }
}

// ─────────────────────────────────────────────
// STAGE BOSS  (one per stage, animated via BOMBER_FRAME_COUNTS)
// ─────────────────────────────────────────────
// Stages 1-7 use StageBoss (bomber sprites); stage 8 uses the BigCore Boss
// move: 'bounce'  – vertical ping-pong
//       'sine'    – smooth sine oscillation
//       'chase'   – tracks player Y
//       'figure8' – horizontal figure-eight
//       'strafe'  – horizontal drift + slow vertical bounce
const BOSS_DEFS = [
    { hp:  500, score: 4000, moveSpd: 1.2, name: 'BOMBER I',   move: 'bounce',  weapons: ['aimed']                  },
    { hp:  700, score: 5000, moveSpd: 1.5, name: 'BOMBER II',  move: 'sine',    weapons: ['laser']                  },
    { hp:  900, score: 6000, moveSpd: 1.8, name: 'BOMBER III', move: 'chase',   weapons: ['bombs','aimed']          },
    { hp: 1150, score: 7000, moveSpd: 2.0, name: 'BOMBER IV',  move: 'figure8', weapons: ['plasma','aimed']         },
    { hp: 1400, score: 7500, moveSpd: 2.2, name: 'BOMBER V',   move: 'bounce',  weapons: ['laser','bombs']          },
    { hp: 1700, score: 8000, moveSpd: 2.5, name: 'BOMBER VI',  move: 'strafe',  weapons: ['plasma','laser']         },
    { hp: 2000, score: 8500, moveSpd: 2.8, name: 'BOMBER VII', move: 'figure8', weapons: ['laser','plasma','bombs'] },
];

// ─────────────────────────────────────────────
// ANIM SPRITE  — reusable frame-sequence player
// ─────────────────────────────────────────────
class AnimSprite {
    // keys   : array of asset-loader keys in playback order
    // fps    : target playback speed in frames-per-second
    // loop   : true = loop forever, false = hold last frame and set .done
    constructor(keys, fps, loop = true) {
        this.keys     = keys;
        this.ticksPerFrame = Math.max(1, Math.round(60 / fps));
        this.loop     = loop;
        this.frameIdx = 0;
        this.tick     = 0;
        this.done     = false;
    }

    update() {
        if (this.done) return;
        this.tick++;
        if (this.tick >= this.ticksPerFrame) {
            this.tick = 0;
            this.frameIdx++;
            if (this.frameIdx >= this.keys.length) {
                if (this.loop) {
                    this.frameIdx = 0;
                } else {
                    this.frameIdx = this.keys.length - 1;
                    this.done = true;
                }
            }
        }
    }

    // Returns the current HTMLImageElement (or null if not yet loaded)
    currentImg() {
        return window._gameAssets ? window._gameAssets.get(this.keys[this.frameIdx]) : null;
    }

    reset() { this.frameIdx = 0; this.tick = 0; this.done = false; }
}

// Per-variant frame counts (bombers 01–08, 1-indexed)
// fly = number of flying frames (_01 … _NN)
// exp = number of explosion frames (_e1 … _eN)
const BOMBER_FRAME_COUNTS = [
    null,                        // [0] unused (1-indexed)
    { fly: 8, exp: 12 },        // 01
    { fly: 4, exp:  8 },        // 02
    { fly: 4, exp:  8 },        // 03
    { fly: 4, exp:  8 },        // 04
    { fly: 4, exp:  8 },        // 05
    { fly: 4, exp:  8 },        // 06
    { fly: 4, exp:  8 },        // 07
    { fly: 4, exp:  8 },        // 08
];

// Which bosses appear per stage.
// yOff  → vertical offset from CH/2
// xOff  → extra rightward offset so bosses enter staggered (0 = first in)
const STAGE_BOSS_CONFIG = [
    [{ type:'stage', defIdx:0, yOff:  0, xOff:  0 }],                                                                              // Stage 1 — solo
    [{ type:'stage', defIdx:1, yOff:  0, xOff:  0 }],                                                                              // Stage 2 — solo
    [{ type:'stage', defIdx:0, yOff:-70, xOff:  0 }, { type:'stage', defIdx:1, yOff: 70, xOff:150 }],                             // Stage 3 — pair, staggered
    [{ type:'stage', defIdx:2, yOff:-70, xOff:  0 }, { type:'stage', defIdx:3, yOff: 70, xOff:150 }],                             // Stage 4 — pair
    [{ type:'stage', defIdx:2, yOff:-80, xOff:  0 }, { type:'stage', defIdx:4, yOff: 80, xOff:150 }],                             // Stage 5 — pair
    [{ type:'stage', defIdx:3, yOff:-75, xOff:  0 }, { type:'stage', defIdx:5, yOff: 75, xOff:150 }],                             // Stage 6 — pair
    [{ type:'stage', defIdx:4, yOff:-90, xOff:  0 }, { type:'stage', defIdx:5, yOff:  0, xOff:180 }, { type:'stage', defIdx:6, yOff: 90, xOff:360 }], // Stage 7 — TRIO
    [{ type:'big',              yOff:-70, xOff:  0 }, { type:'stage', defIdx:6, yOff: 80, xOff:200 }],                             // Stage 8 — BigCore + BOMBER VII
];

class StageBoss {
    constructor(defIdx, yPos) {
        this.stageIdx = defIdx;
        const def = BOSS_DEFS[defIdx] || BOSS_DEFS[0];
        this.x = CW+220; this.y = yPos !== undefined ? yPos : CH/2;
        this.targetX = CW-190;
        this.w = 180; this.h = 72;
        this.hp = def.hp; this.maxHp = def.hp;
        this.score = def.score;
        this.moveSpd = def.moveSpd;
        this.name = def.name;
        this.move    = def.move || 'bounce';
        this.dead = false; this.exploding = false;
        this.bullets = [];
        this.phase = 0;   // 0=entering 1=fighting
        this.moveDir = 1;
        this.moveT   = 0;                   // time counter for pattern math
        this.anchorY = this.y;              // fixed reference for sine/figure8
        this.weapons = def.weapons || ['aimed'];
        this.fireTimer = 0; this.bombTimer = 0; this.plasmaTimer = 0; this.laserTimer = 0;
        this.hitFlash = 0;
        this.turrets = []; // required by collide() loop

        // Build AnimSprite instances for this variant
        const vs = String(defIdx + 1).padStart(2, '0');
        const fc = BOMBER_FRAME_COUNTS[defIdx + 1] || { fly: 4, exp: 8 };
        const flyKeys = Array.from({ length: fc.fly }, (_, i) =>
            `bomber_${vs}_fly_${String(i + 1).padStart(2, '0')}`);
        const expKeys = Array.from({ length: fc.exp }, (_, i) =>
            `bomber_${vs}_exp_${i + 1}`);
        this.flyAnim = new AnimSprite(flyKeys, 8,  true);
        this.expAnim = new AnimSprite(expKeys, 12, false);
    }

    get hb()     { return {x:this.x-this.w/2, y:this.y-this.h/2, w:this.w, h:this.h}; }
    get coreHb() { return {x:this.x-24, y:this.y-24, w:48, h:48}; }
    turretHb()   { return {x:0,y:0,w:0,h:0}; }

    hitCore(dmg) {
        if (this.dead) return;
        this.hp -= dmg; this.hitFlash = 6;
        if (this.hp <= 0) {
            this.hp = 0;
            this.dead = true;
            this.exploding = true;
        }
    }

    hitTurret() { return false; }

    _applyMovement(px, py) {
        this.moveT++;
        switch(this.move) {
            case 'bounce':
                this.y += this.moveDir * this.moveSpd;
                if(this.y > CH-90) this.moveDir = -1;
                if(this.y < 90)    this.moveDir =  1;
                break;
            case 'sine':
                this.y = this.anchorY + Math.sin(this.moveT * 0.02 * this.moveSpd) * 120;
                break;
            case 'chase':
                this.y += (py - this.y) * 0.015 * DIFF_SCALE;
                this.y = Math.max(70, Math.min(CH-70, this.y));
                break;
            case 'figure8':
                this.y = this.anchorY + Math.sin(this.moveT * 0.025 * this.moveSpd) * 110;
                this.x = this.targetX + Math.cos(this.moveT * 0.025 * this.moveSpd * 2) * 40;
                break;
            case 'strafe':
                this.x = this.targetX + Math.sin(this.moveT * 0.018 * this.moveSpd) * 80;
                this.y += this.moveDir * this.moveSpd * 0.7;
                if(this.y > CH-90) this.moveDir = -1;
                if(this.y < 90)    this.moveDir =  1;
                break;
        }
    }

    update(px, py) {
        // While exploding: tick anim, let existing bullets drift, no new fire
        if (this.exploding) {
            this.expAnim.update();
            this.bullets = this.bullets.filter(b => { b.update(); return !b.dead; });
            return;
        }

        // Entering
        if(this.phase===0){
            this.x-=2;
            if(this.x<=this.targetX){ this.x=this.targetX; this.phase=1; }
            this.bullets=this.bullets.filter(b=>{ b.update(); return !b.dead; });
            this.flyAnim.update();
            return;
        }

        // Movement pattern
        this._applyMovement(px, py);

        const rage = this.hp < this.maxHp*0.5;

        // Aimed shots
        if(this.weapons.includes('aimed')){
            const fRate=(rage?22:42)/DIFF_SCALE;
            if(++this.fireTimer>=fRate){
                this.fireTimer=0;
                const a=Math.atan2(py-this.y, px-this.x);
                const spd=4.5*DIFF_SCALE;
                this.bullets.push(new Projectile(this.x-this.w/2, this.y, Math.cos(a)*spd, Math.sin(a)*spd, false,'enemy'));
                if(rage){
                    const s=Math.sin(18*Math.PI/180), c=Math.cos(18*Math.PI/180);
                    this.bullets.push(new Projectile(this.x-this.w/2, this.y, (Math.cos(a)*c-Math.sin(a)*s)*spd, (Math.cos(a)*s+Math.sin(a)*c)*spd, false,'enemy'));
                    this.bullets.push(new Projectile(this.x-this.w/2, this.y, (Math.cos(a)*c+Math.sin(a)*s)*spd, (-Math.cos(a)*s+Math.sin(a)*c)*spd, false,'enemy'));
                }
            }
        }

        // Enemy laser — charges up then fires a burst of fast beams
        if(this.weapons.includes('laser')){
            const lRate=(rage?55:90)/DIFF_SCALE;
            if(++this.laserTimer>=lRate){
                this.laserTimer=0;
                this.laserFired=true;
                const a=Math.atan2(py-this.y, px-this.x);
                const spd=8*DIFF_SCALE;
                const count=rage?5:3;
                for(let i=0;i<count;i++){
                    setTimeout(()=>{
                        if(!this.dead && !this.exploding)
                            this.bullets.push(new Projectile(this.x-this.w/2, this.y, Math.cos(a)*spd, Math.sin(a)*spd, false,'enemy_laser'));
                    }, i*80);
                }
            }
        }

        // Plasma — slow large orbs
        if(this.weapons.includes('plasma')){
            const pRate=(rage?50:85)/DIFF_SCALE;
            if(++this.plasmaTimer>=pRate){
                this.plasmaTimer=0;
                const a=Math.atan2(py-this.y, px-this.x);
                const spd=2.8*DIFF_SCALE;
                this.bullets.push(new Projectile(this.x-this.w/2, this.y, Math.cos(a)*spd, Math.sin(a)*spd, false,'enemy_plasma'));
                if(rage){
                    const spread=Math.PI/8;
                    this.bullets.push(new Projectile(this.x-this.w/2, this.y, Math.cos(a+spread)*spd, Math.sin(a+spread)*spd, false,'enemy_plasma'));
                    this.bullets.push(new Projectile(this.x-this.w/2, this.y, Math.cos(a-spread)*spd, Math.sin(a-spread)*spd, false,'enemy_plasma'));
                }
            }
        }

        // Bombs — slow downward-arcing projectiles
        if(this.weapons.includes('bombs')){
            const bRate=(rage?35:60)/DIFF_SCALE;
            if(++this.bombTimer>=bRate){
                this.bombTimer=0;
                const count=rage ? 3+this.stageIdx : 2+Math.floor(this.stageIdx*0.5);
                for(let i=0;i<count;i++){
                    const off=(i-(count-1)/2)*50;
                    this.bullets.push(new Projectile(this.x+off, this.y, -0.4, 3.8*DIFF_SCALE, false,'enemy_bomb'));
                }
            }
        }

        this.flyAnim.update();
        this.bullets=this.bullets.filter(b=>{ b.update(); return !b.dead; });
        if(this.hitFlash>0) this.hitFlash--;
    }

    draw(ctx) {
        this.bullets.forEach(b=>b.draw(ctx));
        ctx.save();
        ctx.translate(this.x, this.y);

        const anim = this.exploding ? this.expAnim : this.flyAnim;
        const img  = anim.currentImg();

        if (this.exploding) {
            ctx.shadowBlur = 30; ctx.shadowColor = '#f80';
        } else {
            ctx.shadowBlur = 12; ctx.shadowColor = '#f80';
            if (this.hitFlash > 0) { ctx.globalAlpha = 0.5; ctx.filter = 'brightness(8)'; }
        }

        if (img) {
            ctx.drawImage(img, -this.w/2, -this.h/2, this.w, this.h);
        } else {
            ctx.fillStyle = this.exploding ? '#f80' : '#640';
            ctx.fillRect(-this.w/2, -this.h/2, this.w, this.h);
        }

        ctx.filter = 'none'; ctx.globalAlpha = 1; ctx.shadowBlur = 0;
        ctx.restore();

        // Floating health bar above this boss
        if(!this.exploding){
            const bw=140, bh=8;
            const bx=Math.max(4, Math.min(CW-bw-4, this.x-bw/2));
            const by=Math.max(18, this.y-this.h/2-20);
            ctx.fillStyle='rgba(0,0,0,0.7)'; ctx.fillRect(bx-2,by-2,bw+4,bh+4);
            ctx.fillStyle='#530'; ctx.fillRect(bx,by,bw,bh);
            const hf=this.hp/this.maxHp;
            ctx.fillStyle=hf>0.5?'#0f0':hf>0.25?'#ff0':'#f00';
            ctx.fillRect(bx,by,bw*hf,bh);
            ctx.strokeStyle='#888'; ctx.lineWidth=1; ctx.strokeRect(bx,by,bw,bh);
            ctx.fillStyle='#fff'; ctx.font='bold 9px monospace'; ctx.textAlign='center';
            ctx.fillText(this.name, this.x, by-3);
        }
    }
}

// ─────────────────────────────────────────────
// BOSS  (Big Core inspired)
// ─────────────────────────────────────────────
class Boss {
    constructor(yPos) {
        this.x=CW+120; this.y=yPos !== undefined ? yPos : CH/2;
        this.targetX=CW-200;
        this.w=140; this.h=110;
        this.hp=800; this.maxHp=800;
        this.dead=false; this.bullets=[];
        this.phase=0;   // 0=entering, 1=fighting
        this.moveDir=1; this.fireTimer=0; this.spreadTimer=0;
        this.score=12000;
        this.hitFlash=0;

        this.turrets=[
            {dx:-30,dy:-38,hp:12,maxHp:12,dead:false,angle:0,t:0,rate:50/DIFF_SCALE},
            {dx:-30,dy: 38,hp:12,maxHp:12,dead:false,angle:0,t:0,rate:55/DIFF_SCALE},
            {dx: 20,dy:-30,hp:12,maxHp:12,dead:false,angle:0,t:0,rate:45/DIFF_SCALE},
            {dx: 20,dy: 30,hp:12,maxHp:12,dead:false,angle:0,t:0,rate:52/DIFF_SCALE},
        ];
    }

    get hb()    { return {x:this.x-this.w/2,y:this.y-this.h/2,w:this.w,h:this.h}; }
    get coreHb(){ return {x:this.x-18,y:this.y-18,w:36,h:36}; }

    turretHb(t){ return {x:this.x+t.dx-9,y:this.y+t.dy-9,w:18,h:18}; }

    update(px,py) {
        // Enter
        if(this.phase===0){
            this.x-=1.5;
            if(this.x<=this.targetX){this.x=this.targetX;this.phase=1;}
            return;
        }
        // Move vertically
        this.y+=this.moveDir*1.2;
        if(this.y>CH-70) this.moveDir=-1;
        if(this.y<70)    this.moveDir= 1;

        // Turret fire
        this.turrets.forEach((t,i)=>{
            if(t.dead) return;
            const tx=this.x+t.dx, ty=this.y+t.dy;
            t.angle=Math.atan2(py-ty,px-tx);
            t.t++;
            if(t.t>=t.rate){
                t.t=0;
                this.bullets.push(new Projectile(tx,ty,Math.cos(t.angle)*3.5*DIFF_SCALE,Math.sin(t.angle)*3.5*DIFF_SCALE,false,'enemy'));
            }
        });

        // Spread shot from core
        this.spreadTimer++;
        const rage = this.hp < this.maxHp*0.5;
        const sRate = (rage ? 40 : 65) / DIFF_SCALE;
        if(this.spreadTimer>=sRate){
            this.spreadTimer=0;
            const n = rage ? 10 : 7;
            const baseAng=-Math.PI/2;
            for(let i=0;i<n;i++){
                const a=baseAng+(i/(n-1))*Math.PI;
                this.bullets.push(new Projectile(this.x-this.w/2,this.y,Math.cos(a)*5*DIFF_SCALE,Math.sin(a)*5*DIFF_SCALE,false,'enemy'));
            }
            // Full ring burst when enraged
            if(rage){
                for(let i=0;i<12;i++){
                    const a=(i/12)*Math.PI*2;
                    this.bullets.push(new Projectile(this.x,this.y,Math.cos(a)*3.5*DIFF_SCALE,Math.sin(a)*3.5*DIFF_SCALE,false,'enemy'));
                }
            }
        }

        this.bullets=this.bullets.filter(b=>{b.update();return !b.dead;});
        if(this.hitFlash>0) this.hitFlash--;
    }

    hitCore(dmg){ this.hp-=dmg; this.hitFlash=6; if(this.hp<=0){this.hp=0;this.dead=true;} }
    hitTurret(i,dmg){ const t=this.turrets[i]; if(!t||t.dead)return false; t.hp-=dmg; if(t.hp<=0){t.hp=0;t.dead=true;return true;} return false; }

    draw(ctx) {
        this.bullets.forEach(b=>b.draw(ctx));
        ctx.save(); ctx.translate(this.x,this.y);
        ctx.shadowBlur=20; ctx.shadowColor='#f00';

        // Body
        ctx.fillStyle='#300';
        ctx.beginPath();
        ctx.moveTo( this.w/2, 0);
        ctx.lineTo( this.w/4,-this.h/2);
        ctx.lineTo(-this.w/2,-this.h/3);
        ctx.lineTo(-this.w/2, this.h/3);
        ctx.lineTo( this.w/4, this.h/2);
        ctx.closePath(); ctx.fill();

        ctx.fillStyle='#600';
        ctx.beginPath();
        ctx.moveTo( this.w/2-12, 0);
        ctx.lineTo( this.w/4-6,-this.h/2+12);
        ctx.lineTo(-this.w/2+12,-this.h/3+8);
        ctx.lineTo(-this.w/2+12, this.h/3-8);
        ctx.lineTo( this.w/4-6, this.h/2-12);
        ctx.closePath(); ctx.fill();

        // Wing details
        ctx.strokeStyle='#a00'; ctx.lineWidth=2;
        ctx.beginPath(); ctx.moveTo(-this.w/2+5,-this.h/3+4); ctx.lineTo(this.w/4-4,-this.h/2+8); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(-this.w/2+5, this.h/3-4); ctx.lineTo(this.w/4-4, this.h/2-8); ctx.stroke();

        // Core (weak point)
        const cCol=this.hitFlash>0?'#fff':'#ff0';
        ctx.shadowColor=cCol;
        ctx.fillStyle=cCol;
        ctx.beginPath(); ctx.arc(0,0,18,0,Math.PI*2); ctx.fill();
        ctx.fillStyle='#f00';
        ctx.beginPath(); ctx.arc(0,0,10,0,Math.PI*2); ctx.fill();
        ctx.fillStyle='#ff8';
        ctx.beginPath(); ctx.arc(0,0,5,0,Math.PI*2); ctx.fill();

        // Turrets
        this.turrets.forEach(t=>{
            if(t.dead) return;
            ctx.save(); ctx.translate(t.dx,t.dy);
            ctx.shadowColor='#fa0';
            ctx.fillStyle='#640'; ctx.beginPath(); ctx.arc(0,0,9,0,Math.PI*2); ctx.fill();
            ctx.rotate(t.angle);
            ctx.fillStyle='#fa0'; ctx.fillRect(0,-2.5,15,5);
            // Turret HP
            const frac=t.hp/t.maxHp;
            ctx.rotate(-t.angle);
            ctx.fillStyle='#200'; ctx.fillRect(-9,10,18,4);
            ctx.fillStyle=frac>0.5?'#0f0':'#f80'; ctx.fillRect(-9,10,18*frac,4);
            ctx.restore();
        });

        ctx.shadowBlur=0; ctx.restore();

        // Boss health bar
        const bw=220,bh=14,bx=CW/2-bw/2,by=12;
        ctx.fillStyle='rgba(0,0,0,0.7)'; ctx.fillRect(bx-2,by-2,bw+4,bh+4);
        ctx.fillStyle='#300'; ctx.fillRect(bx,by,bw,bh);
        const hf=this.hp/this.maxHp;
        ctx.fillStyle=hf>0.5?'#0f0':hf>0.25?'#ff0':'#f00';
        ctx.fillRect(bx,by,bw*hf,bh);
        ctx.strokeStyle='#aaa'; ctx.lineWidth=1; ctx.strokeRect(bx,by,bw,bh);
        ctx.fillStyle='#fff'; ctx.font='bold 11px monospace'; ctx.textAlign='center';
        ctx.fillText('BIG CORE',CW/2,by-2);
    }
}

// ─────────────────────────────────────────────
// WAVE MANAGER
// ─────────────────────────────────────────────
// Flanker – enters from top or bottom edge, then flies left
class Flanker extends Enemy {
    constructor(x, fromTop) {
        const startY  = fromTop ? -20 : CH+20;
        const targetY = fromTop ? rand(80, CH/2-40) : rand(CH/2+40, CH-80);
        super(x, startY, 'fighter');
        this.w=24; this.h=18; this.hp=1; this.maxHp=1;
        this.fromTop=fromTop; this.targetY=targetY;
        this.vy=fromTop ? 2.5*DIFF_SCALE : -2.5*DIFF_SCALE;
        this.vx=0; this.phase=0;
        this.fireRate=randInt(60,120)/DIFF_SCALE; this.score=150;
    }
    update(px,py) {
        if(this.phase===0){
            this.y+=this.vy;
            if(this.fromTop ? this.y>=this.targetY : this.y<=this.targetY){
                this.y=this.targetY; this.vx=-3*DIFF_SCALE; this.phase=1;
            }
        } else {
            this.x+=this.vx; this.fireTimer++;
            if(this.fireTimer>=this.fireRate){ this.fireTimer=0; this.bullets.push(this.aim(px,py,3.5*DIFF_SCALE)); }
        }
        if(this.x<-40) this.dead=true;
        this.updateBullets();
    }
    draw(ctx) {
        this.drawBullets(ctx);
        ctx.save(); ctx.translate(this.x,this.y);
        ctx.rotate(this.phase===0 ? (this.fromTop ? Math.PI/2 : -Math.PI/2) : 0);
        ctx.shadowBlur=8; ctx.shadowColor='#0af';
        ctx.fillStyle='#058';
        ctx.beginPath();
        ctx.moveTo(-this.w/2,0); ctx.lineTo(this.w/2,-this.h/2);
        ctx.lineTo(this.w/4,0);  ctx.lineTo(this.w/2,this.h/2);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle='#4ff'; ctx.beginPath(); ctx.arc(0,0,4,0,Math.PI*2); ctx.fill();
        ctx.shadowBlur=0; ctx.restore();
    }
}

// Stalker – approaches, stops, fires a burst, then retreats
class Stalker extends Enemy {
    constructor(x,y) {
        super(x,y,'fighter'); this.w=28; this.h=20; this.hp=2; this.maxHp=2;
        this.vx=-2.5*DIFF_SCALE;
        this.targetX=rand(CW*0.35,CW*0.6);
        this.phase=0; // 0=approaching 1=burst-firing 2=retreating
        this.burstCount=0; this.burstMax=5;
        this.burstTimer=0; this.burstRate=18/DIFF_SCALE;
        this.score=300; this.fireRate=999;
    }
    update(px,py) {
        if(this.phase===0){
            this.x+=this.vx;
            if(this.x<=this.targetX){ this.x=this.targetX; this.phase=1; }
        } else if(this.phase===1){
            this.burstTimer++;
            if(this.burstTimer>=this.burstRate && this.burstCount<this.burstMax){
                this.burstTimer=0; this.burstCount++;
                this.bullets.push(this.aim(px,py,4*DIFF_SCALE));
            }
            if(this.burstCount>=this.burstMax && this.burstTimer>=30){ this.phase=2; this.vx=2.5; }
        } else {
            this.x+=this.vx;
        }
        if(this.x>CW+60||this.x<-60) this.dead=true;
        this.updateBullets();
    }
    draw(ctx) {
        this.drawBullets(ctx);
        ctx.save(); ctx.translate(this.x,this.y);
        if(this.phase===2) ctx.scale(-1,1);
        ctx.shadowBlur=10; ctx.shadowColor='#ff8';
        ctx.fillStyle='#640';
        ctx.beginPath();
        ctx.moveTo(-this.w/2,0); ctx.lineTo(this.w/2,-this.h/2);
        ctx.lineTo(this.w/4,0);  ctx.lineTo(this.w/2,this.h/2);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle='#ff4'; ctx.beginPath(); ctx.arc(0,0,5,0,Math.PI*2); ctx.fill();
        const hpFrac=this.hp/this.maxHp;
        ctx.fillStyle='#300'; ctx.fillRect(-12,this.h/2+2,24,4);
        ctx.fillStyle=hpFrac>0.5?'#0f0':'#f80';
        ctx.fillRect(-12,this.h/2+2,24*hpFrac,4);
        ctx.shadowBlur=0; ctx.restore();
    }
}

// Gunship – slow, armoured, 3-way spread
class Gunship extends Enemy {
    constructor(x, y) {
        super(x,y,'gunship'); this.w=34;this.h=22;this.hp=4;this.maxHp=4;
        this.vx=-1.2*DIFF_SCALE; this.fireRate=70/DIFF_SCALE; this.score=350;
    }
    update(px,py) {
        this.x+=this.vx; this.fireTimer++;
        if(this.fireTimer>=this.fireRate){
            this.fireTimer=0;
            const spd=3.2*DIFF_SCALE;
            const dx=px-this.x, dy=py-this.y, l=Math.sqrt(dx*dx+dy*dy)||1;
            const ax=dx/l, ay=dy/l;
            // centre + ±20° spread
            const c20=Math.cos(20*Math.PI/180), s20=Math.sin(20*Math.PI/180);
            this.bullets.push(new Projectile(this.x,this.y, ax*spd, ay*spd, false,'enemy'));
            this.bullets.push(new Projectile(this.x,this.y, (ax*c20-ay*s20)*spd, (ax*s20+ay*c20)*spd, false,'enemy'));
            this.bullets.push(new Projectile(this.x,this.y, (ax*c20+ay*s20)*spd, (-ax*s20+ay*c20)*spd, false,'enemy'));
        }
        if(this.x<-60) this.dead=true;
        this.updateBullets();
    }
    draw(ctx) {
        this.drawBullets(ctx);
        const img=window._gameAssets&&window._gameAssets.get('enemy_gunship');
        ctx.save(); ctx.translate(this.x,this.y);
        if(img){ ctx.drawImage(img,-this.w/2,-this.h/2,this.w,this.h); }
        else {
            ctx.shadowBlur=10; ctx.shadowColor='#f80';
            ctx.fillStyle='#640';
            ctx.fillRect(-this.w/2,-this.h/2,this.w,this.h);
            ctx.fillStyle='#fa4'; ctx.beginPath(); ctx.arc(0,0,7,0,Math.PI*2); ctx.fill();
            ctx.shadowBlur=0;
        }
        const hpFrac=this.hp/this.maxHp;
        ctx.fillStyle='#300'; ctx.fillRect(-14,this.h/2+2,28,4);
        ctx.fillStyle=hpFrac>0.5?'#0f0':'#f80'; ctx.fillRect(-14,this.h/2+2,28*hpFrac,4);
        ctx.restore();
    }
}

// Interceptor – figure-S path, closes in and fires burst
class Interceptor extends Enemy {
    constructor(x, y) {
        super(x,y,'interceptor'); this.w=26;this.h=16;this.hp=2;this.maxHp=2;
        this.vx=-3.5*DIFF_SCALE; this.baseY=y; this.t=0;
        this.burstCount=0; this.burstMax=4; this.burstTimer=0;
        this.phase=0; // 0=approach 1=burst
        this.score=250; this.fireRate=999;
    }
    update(px,py) {
        this.t+=0.07;
        if(this.phase===0){
            this.x+=this.vx;
            this.y=this.baseY+Math.sin(this.t)*50;
            if(this.x<px+120){ this.phase=1; this.vx=-0.5; }
        } else {
            this.x+=this.vx;
            this.y=this.baseY+Math.sin(this.t)*30;
            this.burstTimer++;
            if(this.burstTimer>=10/DIFF_SCALE && this.burstCount<this.burstMax){
                this.burstTimer=0; this.burstCount++;
                this.bullets.push(this.aim(px,py,5*DIFF_SCALE));
            }
            if(this.burstCount>=this.burstMax){ this.vx=-4; }
        }
        if(this.x<-50||this.x>CW+80) this.dead=true;
        this.updateBullets();
    }
    draw(ctx) {
        this.drawBullets(ctx);
        const img=window._gameAssets&&window._gameAssets.get('enemy_interceptor');
        ctx.save(); ctx.translate(this.x,this.y);
        if(img){ ctx.drawImage(img,-this.w/2,-this.h/2,this.w,this.h); }
        else {
            ctx.shadowBlur=8; ctx.shadowColor='#0ff';
            ctx.fillStyle='#046';
            ctx.beginPath();
            ctx.moveTo(this.w/2,0); ctx.lineTo(-this.w/2,-this.h/2);
            ctx.lineTo(-this.w/4,0); ctx.lineTo(-this.w/2,this.h/2);
            ctx.closePath(); ctx.fill();
            ctx.fillStyle='#4ff'; ctx.beginPath(); ctx.arc(0,0,4,0,Math.PI*2); ctx.fill();
            ctx.shadowBlur=0;
        }
        const hpFrac=this.hp/this.maxHp;
        ctx.fillStyle='#200'; ctx.fillRect(-11,this.h/2+2,22,4);
        ctx.fillStyle=hpFrac>0.5?'#0f0':'#f80'; ctx.fillRect(-11,this.h/2+2,22*hpFrac,4);
        ctx.restore();
    }
}

// Moai – classic terrain idol, fires 8-directional ring burst
class Moai extends Enemy {
    constructor(x, y) {
        super(x,y,'moai'); this.w=28;this.h=34;this.hp=5;this.maxHp=5;
        this.vx=0; this.fireRate=180/DIFF_SCALE; this.score=400;
        this._scrollX=0;
    }
    update(px,py,scrollSpd) {
        this.x-=scrollSpd; this._scrollX=scrollSpd;
        this.fireTimer++;
        if(this.fireTimer>=this.fireRate){
            this.fireTimer=0;
            const spd=3.5*DIFF_SCALE;
            for(let a=0;a<8;a++){
                const ang=a*Math.PI/4;
                this.bullets.push(new Projectile(this.x,this.y,Math.cos(ang)*spd,Math.sin(ang)*spd,false,'enemy'));
            }
        }
        if(this.x<-40) this.dead=true;
        this.updateBullets();
    }
    draw(ctx) {
        this.drawBullets(ctx);
        const img=window._gameAssets&&window._gameAssets.get('enemy_moai');
        ctx.save(); ctx.translate(this.x,this.y);
        if(img){
            ctx.drawImage(img,-this.w/2,-this.h/2,this.w,this.h);
        } else {
            ctx.shadowBlur=8; ctx.shadowColor='#8af';
            ctx.fillStyle='#557'; ctx.fillRect(-12,-17,24,34);
            ctx.fillStyle='#aac'; ctx.fillRect(-8,-14,16,12);
            ctx.fillStyle='#557'; ctx.fillRect(-6,2,12,6);
            ctx.shadowBlur=0;
        }
        const hpFrac=this.hp/this.maxHp;
        ctx.fillStyle='#200'; ctx.fillRect(-12,this.h/2+2,24,4);
        ctx.fillStyle=hpFrac>0.5?'#0f0':'#f80'; ctx.fillRect(-12,this.h/2+2,24*hpFrac,4);
        ctx.restore();
    }
}

// Scout – extreme speed diagonal dasher, fires one burst mid-screen then exits
class Scout extends Enemy {
    constructor(x, y) {
        super(x,y,'scout'); this.w=18;this.h=12;this.hp=1;this.maxHp=1;
        const upward=Math.random()<0.5;
        this.vx=-6.5*DIFF_SCALE;
        this.vy=(upward?-1:1)*2.5*DIFF_SCALE;
        this.fired=false; this.score=120; this.fireRate=999;
    }
    update(px,py) {
        this.x+=this.vx; this.y+=this.vy;
        if(!this.fired && this.x<px+60){
            this.fired=true;
            for(let i=-1;i<=1;i++) this.bullets.push(this.aim(px,py+i*30,5.5*DIFF_SCALE));
        }
        if(this.x<-40||this.y<-40||this.y>CH+40) this.dead=true;
        this.updateBullets();
    }
    draw(ctx) {
        this.drawBullets(ctx);
        ctx.save(); ctx.translate(this.x,this.y);
        ctx.rotate(Math.atan2(this.vy,this.vx));
        ctx.shadowBlur=8; ctx.shadowColor='#f0f';
        ctx.fillStyle='#808';
        ctx.beginPath();
        ctx.moveTo(this.w/2,0); ctx.lineTo(-this.w/2,-this.h/2); ctx.lineTo(-this.w/4,0); ctx.lineTo(-this.w/2,this.h/2);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle='#f4f'; ctx.beginPath(); ctx.arc(0,0,3,0,Math.PI*2); ctx.fill();
        ctx.shadowBlur=0; ctx.restore();
    }
}

// Carrier – slow heavy ship, ejects 3 drones when destroyed
class Carrier extends Enemy {
    constructor(x, y) {
        super(x,y,'carrier'); this.w=48;this.h=32;this.hp=8;this.maxHp=8;
        this.vx=-0.9*DIFF_SCALE; this.fireRate=90/DIFF_SCALE; this.score=600;
        this._eject=false;
    }
    update(px,py) {
        this.x+=this.vx; this.fireTimer++;
        if(this.fireTimer>=this.fireRate){
            this.fireTimer=0;
            this.bullets.push(this.aim(px,py,3.5*DIFF_SCALE));
            this.bullets.push(this.aim(px,py-30,3.5*DIFF_SCALE));
            this.bullets.push(this.aim(px,py+30,3.5*DIFF_SCALE));
        }
        if(this.x<-70) this.dead=true;
        this.updateBullets();
    }
    ejectDrones() {
        // called by collision code when carrier dies
        const drones=[];
        for(let i=0;i<3;i++){
            const ang=Math.PI*0.6+i*(Math.PI*0.4/2);
            drones.push(new Drone(this.x, this.y+(-1+i)*20, ang));
        }
        return drones;
    }
    draw(ctx) {
        this.drawBullets(ctx);
        ctx.save(); ctx.translate(this.x,this.y);
        ctx.shadowBlur=12; ctx.shadowColor='#0f8';
        ctx.fillStyle='#035';
        ctx.fillRect(-this.w/2,-this.h/2,this.w,this.h);
        ctx.fillStyle='#0a4';
        ctx.fillRect(-this.w/2+6,-this.h/2+6,this.w-12,this.h-12);
        ctx.fillStyle='#4f8'; ctx.beginPath(); ctx.arc(0,0,8,0,Math.PI*2); ctx.fill();
        // bay doors hint
        ctx.strokeStyle='#0f6'; ctx.lineWidth=1;
        for(let i=-1;i<=1;i++){ ctx.beginPath(); ctx.moveTo(-8,i*10); ctx.lineTo(-this.w/2+2,i*10); ctx.stroke(); }
        const hpFrac=this.hp/this.maxHp;
        ctx.fillStyle='#200'; ctx.fillRect(-20,this.h/2+3,40,5);
        ctx.fillStyle=hpFrac>0.5?'#0f0':'#f80'; ctx.fillRect(-20,this.h/2+3,40*hpFrac,5);
        ctx.shadowBlur=0; ctx.restore();
    }
}

// Drone – tiny, fast, swarms in groups, no shooting but highly evasive
class Drone extends Enemy {
    constructor(x, y, angle) {
        super(x,y,'drone'); this.w=14;this.h=10;this.hp=1;this.maxHp=1;
        this.angle=angle||0; this.spd=4.5*DIFF_SCALE;
        this.vx=Math.cos(this.angle)*this.spd; this.vy=Math.sin(this.angle)*this.spd;
        this.t=rand(0,Math.PI*2); this.wobble=rand(0.8,1.6);
        this.score=80; this.fireRate=999;
    }
    update(px,py) {
        this.t+=0.06;
        this.x+=this.vx+Math.sin(this.t*this.wobble)*1.5;
        this.y+=this.vy+Math.cos(this.t*this.wobble)*1.5;
        if(this.x<-30||this.x>CW+30||this.y<-30||this.y>CH+30) this.dead=true;
        this.updateBullets();
    }
    draw(ctx) {
        ctx.save(); ctx.translate(this.x,this.y);
        ctx.rotate(Math.atan2(this.vy,this.vx));
        ctx.shadowBlur=6; ctx.shadowColor='#ff0';
        ctx.fillStyle='#880';
        ctx.beginPath();
        ctx.moveTo(this.w/2,0); ctx.lineTo(-this.w/2,-this.h/2); ctx.lineTo(-this.w/4,0); ctx.lineTo(-this.w/2,this.h/2);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle='#ff8'; ctx.beginPath(); ctx.arc(-this.w/4,0,2.5,0,Math.PI*2); ctx.fill();
        ctx.shadowBlur=0; ctx.restore();
    }
}

// ─────────────────────────────────────────────
// RESCUE DRONE  (spawns when player < 50% energy)
// ─────────────────────────────────────────────
class RescueDrone extends Enemy {
    constructor(x, y) {
        super(x, y, 'rescue_drone');
        this.w=14; this.h=14; this.hp=1; this.maxHp=1;
        this.vx=-1.5; this.score=0; this.t=0;
    }
    dropCapsule() { return false; }
    dropEnergy()  { return true; }
    update() {
        this.t++;
        this.x+=this.vx;
        this.y+=Math.sin(this.t*0.07)*1.2;
        if(this.x<-20) this.dead=true;
    }
    draw(ctx) {
        const pulse=0.7+0.3*Math.sin(this.t*0.18);
        ctx.shadowBlur=10*pulse; ctx.shadowColor='#0f8';
        ctx.fillStyle=`rgba(0,180,80,${0.85*pulse})`;
        ctx.beginPath(); ctx.arc(this.x,this.y,7,0,Math.PI*2); ctx.fill();
        ctx.fillStyle='#aff'; ctx.shadowBlur=0;
        ctx.beginPath(); ctx.arc(this.x-2,this.y-2,2,0,Math.PI*2); ctx.fill();
        ctx.fillStyle='#fff'; ctx.font='bold 7px monospace';
        ctx.textAlign='center'; ctx.textBaseline='middle';
        ctx.fillText('E',this.x,this.y+1);
        ctx.textBaseline='alphabetic';
    }
}

class WaveManager {
    constructor() { this.timer=0; this.waveIdx=0; }
    update(enemies, terrain, progress) {
        this.timer++;
        if(this.timer % Math.round(90 / DIFF_SCALE) !== 0) return [];
        this.waveIdx++;

        const newEnemies=[];
        const wt = this.waveIdx % 23;

        switch(wt) {
            case 0: // Basic stream
                for(let i=0;i<5;i++) newEnemies.push(new Fighter(CW+20+i*35, rand(90,CH-130)));
                break;
            case 1: // Wave formation
                for(let i=0;i<7;i++) newEnemies.push(new WaveEnemy(CW+20+i*30, CH/2, i*0.5));
                break;
            case 2: // V-formation fighters
                [0,1,2,3,2,1,0].forEach((d,i)=> newEnemies.push(new Fighter(CW+20+d*35, 70+i*55)));
                break;
            case 3: // Divers
                for(let i=0;i<5;i++) newEnemies.push(new Diver(CW+20+i*40, rand(80,CH-120)));
                break;
            case 4: // Ground + ceiling turrets
                for(let i=0;i<2;i++){
                    const wx=terrain.scrollX+CW+50+i*90;
                    newEnemies.push(new Turret(CW+50+i*90, terrain.floorY(wx)-12));
                    newEnemies.push(new Turret(CW+70+i*90, terrain.ceilY(wx)+12));
                }
                break;
            case 5: // Heavy
                newEnemies.push(new Heavy(CW+20, CH/2-30));
                newEnemies.push(new Heavy(CW+20, CH/2+30));
                break;
            case 6: // Mixed wave
                for(let i=0;i<3;i++) newEnemies.push(new WaveEnemy(CW+20+i*40, rand(100,CH-140), i*0.4));
                for(let i=0;i<2;i++) newEnemies.push(new Fighter(CW+140+i*50, rand(80,CH-120)));
                break;
            case 7: // Dense divers
                for(let i=0;i<4;i++) newEnemies.push(new Diver(CW+20+i*30, 80+i*80));
                break;
            case 8: // Flanker pincer – top and bottom simultaneously
                for(let i=0;i<3;i++){
                    newEnemies.push(new Flanker(CW+20+i*60, true));
                    newEnemies.push(new Flanker(CW+20+i*60, false));
                }
                break;
            case 9: // Stalker ambush
                newEnemies.push(new Stalker(CW+20, CH/2-40));
                newEnemies.push(new Stalker(CW+80, CH/2+40));
                break;
            case 10: // Fighter rush – dense stream
                for(let i=0;i<8;i++) newEnemies.push(new Fighter(CW+20+i*28, rand(80,CH-100)));
                break;
            case 11: // Flankers + wave escorts
                for(let i=0;i<2;i++){
                    newEnemies.push(new Flanker(CW+20+i*80, true));
                    newEnemies.push(new Flanker(CW+20+i*80, false));
                }
                for(let i=0;i<3;i++) newEnemies.push(new WaveEnemy(CW+180+i*40, rand(100,CH-140), i*0.5));
                break;
            case 12: // Stalker + turret cover
                newEnemies.push(new Stalker(CW+20, CH/2));
                for(let i=0;i<2;i++){
                    const wx=terrain.scrollX+CW+60+i*100;
                    newEnemies.push(new Turret(CW+60+i*100, terrain.floorY(wx)-12));
                }
                break;
            case 13: // All-out assault
                for(let i=0;i<3;i++) newEnemies.push(new Fighter(CW+20+i*35, rand(80,CH-100)));
                for(let i=0;i<2;i++) newEnemies.push(new Diver(CW+140+i*40, rand(80,CH-120)));
                newEnemies.push(new Flanker(CW+240, true));
                newEnemies.push(new Flanker(CW+240, false));
                break;
            case 14: // Moai ring-fire row
                for(let i=0;i<2;i++){
                    const wx=terrain.scrollX+CW+50+i*110;
                    newEnemies.push(new Moai(CW+50+i*110, terrain.floorY(wx)-17));
                }
                break;
            case 15: // Gunship escort
                newEnemies.push(new Gunship(CW+20, CH/2));
                for(let i=0;i<2;i++) newEnemies.push(new Fighter(CW+60+i*40, CH/2-50+i*100));
                break;
            case 16: // Interceptor squad
                for(let i=0;i<3;i++) newEnemies.push(new Interceptor(CW+20+i*60, rand(90,CH-130)));
                break;
            case 17: // Drone swarm
                for(let i=0;i<8;i++){
                    const ang=rand(Math.PI*0.6, Math.PI*1.4);
                    newEnemies.push(new Drone(CW+rand(20,80), rand(60,CH-60), ang));
                }
                break;
            case 18: // Gunship + interceptors + drones
                newEnemies.push(new Gunship(CW+20, CH/2-20));
                newEnemies.push(new Interceptor(CW+80, CH/2+40));
                for(let i=0;i<5;i++){
                    const ang=rand(Math.PI*0.7, Math.PI*1.3);
                    newEnemies.push(new Drone(CW+rand(20,100), rand(60,CH-60), ang));
                }
                break;
            case 19: // Scout blitz – diagonal attackers from all angles
                for(let i=0;i<5;i++) newEnemies.push(new Scout(CW+20+i*30, rand(60,CH-60)));
                break;
            case 20: // Carrier + fighter escort
                newEnemies.push(new Carrier(CW+20, CH/2));
                for(let i=0;i<3;i++) newEnemies.push(new Fighter(CW+80+i*35, CH/2-60+i*60));
                break;
            case 21: // Carrier pair + scouts
                newEnemies.push(new Carrier(CW+20, CH/2-40));
                newEnemies.push(new Carrier(CW+20, CH/2+40));
                for(let i=0;i<3;i++) newEnemies.push(new Scout(CW+80+i*30, rand(60,CH-60)));
                break;
            case 22: // Full chaos – every type
                newEnemies.push(new Gunship(CW+20, CH/2));
                newEnemies.push(new Carrier(CW+80, CH/2-50));
                for(let i=0;i<3;i++) newEnemies.push(new Scout(CW+40+i*40, rand(60,CH-60)));
                for(let i=0;i<2;i++) newEnemies.push(new Interceptor(CW+160+i*50, rand(80,CH-80)));
                for(let i=0;i<4;i++){
                    const ang=rand(Math.PI*0.65, Math.PI*1.35);
                    newEnemies.push(new Drone(CW+rand(20,120), rand(50,CH-50), ang));
                }
                break;
        }
        return newEnemies;
    }
}

// ─────────────────────────────────────────────
// PLAYER
// ─────────────────────────────────────────────
class Player {
    constructor() {
        this.x=100; this.y=CH/2;
        this.w=34; this.h=20;
        this.baseSpeed=3.5; this.speedLevel=0;
        const hitDmgPerDiff=[10,20,30];
        this.maxEnergy=100; this.energy=100;
        this.hitDmg=hitDmgPerDiff[selectedDiffIdx];
        this.dead=false; this.invTimer=0;
        // Weapons
        this.weapon='default';
        this.doubleLevel=0;  // 0=none 1=double 2=double-33° 3=triple 4=triple±33°
        this.missileLevel=0; // 0=none 1=single 2=double
        this.fireTimer=0; this.fireRate=8;
        this.missileTimer=0; this.missileRate=35;
        this.bullets=[]; this.missiles=[];
        // Power-up bar
        this.puIdx=-1;
        // Companions
        this.options=[]; this.shieldBalls=[]; this.fullShield=null;
        this.optionCount=0; this.shieldLevel=0; this.shieldHp=0;
        // History
        this.hist=[];
        this.hitFlash=0; this.flameT=0;
    }

    get speed() { return this.baseSpeed + this.speedLevel*0.7; }
    get hb()    { return {x:this.x-this.w/2+5,y:this.y-this.h/2+4,w:this.w-10,h:this.h-8}; }
    get alive() { return !this.dead; }

    update(inp, terrain, audio) {
        if(this.dead) return;

        // Movement
        const mx=inp.actions.moveX, my=inp.actions.moveY;
        const moving=mx!==0||my!==0;
        this.x += mx * this.speed;
        this.y += my * this.speed;
        this.x = Math.max(18, Math.min(CW-18, this.x));
        this.y = Math.max(18, Math.min(CH-18, this.y));

        // Moving drains energy
        if(moving) {
            this.energy=Math.max(0, this.energy-0.04);
            if(this.energy<=0 && !this.dead){
                this.dead=true;
                if(audio) audio.play('player_die');
            }
        }

        // Terrain
        if(terrain) {
            const gy=terrain.screenFloorY(this.x), cy=terrain.screenCeilY(this.x);
            if(this.y+this.h/2 > gy){ this.y=gy-this.h/2; this.die(); }
            if(this.y-this.h/2 < cy){ this.y=cy+this.h/2; this.die(); }
        }

        // History
        this.hist.push({x:this.x,y:this.y});
        if(this.hist.length>400) this.hist.shift();

        // Fire
        this.fireTimer++;
        if(inp.actions.fire && this.fireTimer>=this.fireRate){
            this.fireTimer=0; this._fire(audio);
            // Options fire
            this.options.forEach(opt=>{
                this.bullets.push(...opt.shoot(this.weapon, this.doubleLevel));
            });
        }

        // Missile — same fire button, independent slower rate
        if(inp.actions.fire && this.missileLevel > 0) {
            this.missileTimer++;
            if(this.missileTimer >= this.missileRate) {
                this.missileTimer=0;
                this.missiles.push(new Missile(this.x+10, this.y+5, 7));
                if(this.missileLevel >= 2) this.missiles.push(new Missile(this.x+10, this.y-5, -7));
                if(audio) audio.play('shoot_missile');
            }
        } else {
            this.missileTimer=0;
        }

        // Update projectiles
        this.bullets=this.bullets.filter(b=>{b.update();return !b.dead;});
        this.missiles=this.missiles.filter(m=>{m.update(terrain);return !m.dead;});

        // Options / shield fireballs
        this.options.forEach(o=>o.update());
        this.shieldBalls.forEach(sb=>sb.update(this));
        if(this.fullShield) this.fullShield.update(this);

        // Timers
        if(this.invTimer>0) this.invTimer--;
        if(this.hitFlash>0) this.hitFlash--;
        this.flameT=(this.flameT+1)%20;
    }

    _fire(audio) {
        if(this.weapon==='plasma'){
            this.bullets.push(new Projectile(this.x+this.w/2,this.y,6,0,true,'plasma'));
            if(audio) audio.play('shoot_plasma');
        } else if(this.weapon==='laser'){
            this.bullets.push(new Projectile(this.x+this.w/2,this.y,18,0,true,'laser'));
            if(audio) audio.play('shoot_laser');
        } else if(this.weapon==='double'){
            const ox=this.x+this.w/2;
            const c=Math.cos(33*Math.PI/180), s=Math.sin(33*Math.PI/180);
            if(this.doubleLevel===1){
                // DOUBLE: two straight bullets
                this.bullets.push(new Projectile(ox,this.y-4,14,0,true,'bullet'));
                this.bullets.push(new Projectile(ox,this.y+4,14,0,true,'double'));
            } else if(this.doubleLevel===2){
                // DOUBLE -33°: two bullets angled downward
                this.bullets.push(new Projectile(ox,this.y-4,14*c,14*s,true,'double'));
                this.bullets.push(new Projectile(ox,this.y+4,14*c,14*s,true,'double'));
            } else if(this.doubleLevel===3){
                // TRIPLE: three straight bullets
                this.bullets.push(new Projectile(ox,this.y-6,14,0,true,'double'));
                this.bullets.push(new Projectile(ox,this.y,  14,0,true,'bullet'));
                this.bullets.push(new Projectile(ox,this.y+6,14,0,true,'double'));
            } else if(this.doubleLevel===4){
                // WAVE: single wave-oscillating shot
                this.bullets.push(new Projectile(ox,this.y,18,0,true,'wave'));
            } else {
                // TRIPLE ±33°: fan spread
                this.bullets.push(new Projectile(ox,this.y,14*c,-14*s,true,'double')); // +33° up
                this.bullets.push(new Projectile(ox,this.y,14,  0,    true,'bullet')); // straight
                this.bullets.push(new Projectile(ox,this.y,14*c, 14*s,true,'double')); // -33° down
            }
            if(audio) audio.play('shoot_double');
        } else {
            this.bullets.push(new Projectile(this.x+this.w/2,this.y,14,0,true,'bullet'));
            if(audio) audio.play('shoot_default');
        }
    }

    die() {
        if(this.invTimer>0||this.dead) return;
        this.energy=Math.max(0, this.energy-this.hitDmg);
        if(this.energy<=0){ this.dead=true; return; }
        this.invTimer=90; this.hitFlash=15;
    }

    restoreEnergy(amount) {
        this.energy=Math.min(this.maxEnergy, this.energy+amount);
    }

    isDisabled(idx) {
        if (idx===0) return this.speedLevel >= 3;
        if (idx===1) return this.missileLevel >= 2;
        if (idx===2) return this.doubleLevel>=5;
        if (idx===3) return false;
        if (idx===4) return this.optionCount >= 4;
        if (idx===5) return this.shieldLevel>=2;
        return false;
    }

    getPuName(i) {
        if (i===1) return this.missileLevel===1 ? 'D-MISSILE' : 'MISSILE';
        if (i===2) {
            if(this.doubleLevel===0) return 'DOUBLE';
            if(this.doubleLevel===1) return 'DBL-33\u00b0';
            if(this.doubleLevel===2) return 'TRIPLE';
            if(this.doubleLevel===3) return 'WAVE';
            return 'TRI\u00b133\u00b0';
        }
        if (i===3) return this.weapon==='laser' ? 'PLASMA' : 'LASER';
        if (i===5) return this.shieldLevel===0 ? 'SHIELD' : 'F-SHIELD';
        return PU_NAMES[i];
    }

    collectCapsule() {
        let next = (this.puIdx + 1) % 6;
        for (let i=0; i<6; i++) {
            if (!this.isDisabled(next)) { this.puIdx = next; return; }
            next = (next + 1) % 6;
        }
        this.puIdx = -1; // all disabled
    }

    activate() {
        if(this.puIdx<0) return;
        switch(this.puIdx){
            case 0: this.speedLevel=Math.min(3,this.speedLevel+1); break;
            case 1: this.missileLevel=Math.min(2,this.missileLevel+1); break;
            case 2:
                if(this.doubleLevel<5){ this.doubleLevel++; this.weapon='double'; }
                break;
            case 3: this.weapon=this.weapon==='laser'?'plasma':'laser'; break;
            case 4:
                if(this.optionCount<4){
                    this.options.push(new OptionUnit(this.hist,(this.optionCount+1)*70));
                    this.optionCount++;
                } break;
            case 5:
                if(this.shieldLevel===0){
                    this.shieldLevel=1;
                    this.shieldHp=5;
                    this.shieldBalls=[new ShieldFireball(-11), new ShieldFireball(11)];
                } else if(this.shieldLevel===1){
                    this.shieldLevel=2;
                    this.shieldHp=5;
                    this.shieldBalls=[];
                    this.fullShield=new FullShield();
                } break;
        }
        this.puIdx=-1;
    }

    draw(ctx) {
        if(this.dead) return;
        if(this.invTimer>0 && Math.floor(this.invTimer/5)%2===0) return;

        // Options behind ship
        this.options.forEach(o=>o.draw(ctx));

        ctx.save(); ctx.translate(this.x,this.y);

        // Engine flame
        const fl=8+Math.sin(this.flameT/20*Math.PI*2)*5;
        ctx.shadowBlur=12; ctx.shadowColor='#f80';
        ctx.fillStyle=`hsl(${30+this.flameT*6},100%,55%)`;
        ctx.beginPath();
        ctx.moveTo(-this.w/2,0);
        ctx.lineTo(-this.w/2-fl,-5); ctx.lineTo(-this.w/2-fl*0.6,0);
        ctx.lineTo(-this.w/2-fl, 5); ctx.closePath(); ctx.fill();

        // Body — sprite
        ctx.shadowBlur=12; ctx.shadowColor='#0af';
        const shipImg=window._gameAssets&&window._gameAssets.get('player_ship');
        if(shipImg){
            if(this.hitFlash>0){ ctx.globalAlpha=0.5; ctx.filter='brightness(10)'; }
            ctx.drawImage(shipImg, -this.w/2, -this.h/2, this.w, this.h);
            ctx.filter='none'; ctx.globalAlpha=1;
        } else {
            const col=this.hitFlash>0?'#fff':'#0af';
            ctx.fillStyle=col;
            ctx.beginPath();
            ctx.moveTo(this.w/2,0); ctx.lineTo(this.w/4,-this.h/3);
            ctx.lineTo(-this.w/4,-this.h/3); ctx.lineTo(-this.w/2,-this.h/6);
            ctx.lineTo(-this.w/2,this.h/6); ctx.lineTo(-this.w/4,this.h/3);
            ctx.lineTo(this.w/4,this.h/3); ctx.closePath(); ctx.fill();
        }

        ctx.shadowBlur=0; ctx.restore();

        // Bullets/missiles
        this.bullets.forEach(b=>b.draw(ctx));
        this.missiles.forEach(m=>m.draw(ctx));

        // Shield fireballs / full shield (in front of ship)
        this.shieldBalls.forEach(sb=>sb.draw(ctx));
        if(this.fullShield) this.fullShield.draw(ctx);
    }
}

// ─────────────────────────────────────────────
// HUD
// ─────────────────────────────────────────────
class HUD {
    draw(ctx, player, score) {
        // Score
        ctx.fillStyle='#fff'; ctx.font='bold 14px monospace'; ctx.textAlign='left';
        ctx.fillText(`SCORE: ${String(score).padStart(8,'0')}`,10,18);

        // Energy bar
        const barW=120, barH=16, barX=CW-220, barY=4;
        const frac=Math.max(0, player.energy/player.maxEnergy);
        const forceBarImg=window._gameAssets&&window._gameAssets.get('force_bar');
        ctx.fillStyle='#111'; ctx.fillRect(barX, barY, barW, barH);
        if(forceBarImg){
            ctx.save();
            ctx.beginPath(); ctx.rect(barX, barY, barW*frac, barH); ctx.clip();
            ctx.drawImage(forceBarImg, barX, barY, barW, barH);
            ctx.restore();
        } else {
            const energyColor=frac>0.5?'#0f0':frac>0.25?'#f80':'#f00';
            ctx.fillStyle=energyColor; ctx.fillRect(barX, barY, barW*frac, barH);
        }
        ctx.strokeStyle='#888'; ctx.lineWidth=1; ctx.strokeRect(barX, barY, barW, barH);
        ctx.fillStyle='#fff'; ctx.font='bold 10px monospace'; ctx.textAlign='right';
        ctx.fillText('ENERGY', barX-4, barY+12);
        ctx.textAlign='left';
        ctx.fillText(`${Math.ceil(frac*100)}%`, barX+barW+4, barY+12);

        this._drawPowerBar(ctx, player);
    }

    _drawPowerBar(ctx, p) {
        const sw=86, sh=22, sy=CH-28, sx=(CW-sw*6)/2;
        ctx.fillStyle='rgba(0,0,0,0.75)';
        ctx.fillRect(sx-4,sy-4,sw*6+8,sh+8);

        PU_NAMES.forEach((_,i)=>{ const name=p.getPuName(i);
            const bx=sx+i*sw;
            const sel=p.puIdx===i;
            const dis=p.isDisabled(i);
            ctx.fillStyle=dis?'#0a0a0a':sel?'#443300':'#111';
            ctx.fillRect(bx,sy,sw-2,sh);
            ctx.strokeStyle=dis?'#222':sel?'#ff0':'#333';
            ctx.lineWidth=sel?2:1;
            ctx.strokeRect(bx,sy,sw-2,sh);
            ctx.fillStyle=dis?'#2a2a2a':sel?'#ff0':'#666';
            ctx.font=`${sel&&!dis?'bold ':''}9px monospace`;
            ctx.textAlign='center';
            ctx.fillText(name,bx+(sw-2)/2,sy+sh/2+4);
            if(dis){
                ctx.fillStyle='#333';
                ctx.fillText('──',bx+(sw-2)/2,sy+sh/2+4);
            }
            ctx.fillStyle=dis?'#2a2a2a':sel?'#fa0':'#444';
            ctx.font='8px monospace';
            ctx.fillText(i+1,bx+5,sy+9);
        });

        if(p.puIdx>=0){
            ctx.fillStyle='#ff0'; ctx.font='bold 11px monospace'; ctx.textAlign='center';
            ctx.fillText(`▶ ${p.getPuName(p.puIdx)} ◀   [SHIFT / □ to activate]`,CW/2,sy-7);
        }
    }
}

// ─────────────────────────────────────────────
// AUDIO MANAGER
// ─────────────────────────────────────────────
class AudioManager {
    constructor() {
        this._music     = null;
        this._musicKey  = null;
        this._sfx       = {};
        this.musicVol   = 0.55;
        this.sfxVol     = 0.75;

        // Background music tracks (in /music/)
        this._tracks = {
            menu        : '/music/menu.mp3',
            gameplay_01 : '/music/gameplay_01.mp3',
            gameplay_02 : '/music/gameplay_02.mp3',
            gameplay_03 : '/music/gameplay_03.mp3',
            gameplay_04 : '/music/gameplay_04.mp3',
            gameplay_05 : '/music/gameplay_05.mp3',
            gameplay_06 : '/music/gameplay_06.mp3',
            gameplay_07 : '/music/gameplay_07.mp3',
            gameplay_08 : '/music/gameplay_08.mp3',
            hiscores    : '/music/hiscores.mp3',
            gameover    : '/music/gameover.mp3',
        };

        // SFX (in /sound/) — silent fail if file missing
        const sfxKeys = [
            'menu_change',
            'shoot_default','shoot_double','shoot_laser','shoot_missile','shoot_plasma',
            'player_hit','player_die','player_respawn',
            'capsule_collect','powerup_activate','shield_block',
            'enemy_shoot','enemy_explode_small','enemy_explode_big','turret_fire',
            'boss_intro','boss_turret_destroyed','boss_hit','boss_explode','boss_destroyed',
            'boss_sonic_gun',
            'pause','stage_clear',
        ];
        sfxKeys.forEach(k => {
            const a = new Audio(`/sound/${k}.wav`);
            a.preload = 'auto';
            this._sfx[k] = a;
        });
    }

    playMusic(key) {
        if (this._musicKey === key) return;
        if (this._music) { this._music.pause(); this._music.currentTime = 0; }
        const src = this._tracks[key];
        if (!src) return;
        this._music = new Audio(src);
        this._music.loop   = true;
        this._music.volume = this.musicVol;
        this._musicKey = key;
        this._music.play().catch(()=>{ this._musicKey = null; });
    }

    playGameplayMusic(key, onEnded) {
        if (this._music) { this._music.pause(); this._music.currentTime = 0; }
        const src = this._tracks[key];
        if (!src) return;
        this._music = new Audio(src);
        this._music.loop   = false;
        this._music.volume = this.musicVol;
        this._musicKey = key;
        if (onEnded) this._music.addEventListener('ended', onEnded);
        this._music.play().catch(()=>{ this._musicKey = null; });
    }

    stopMusic() {
        if (this._music) { this._music.pause(); this._music.currentTime = 0; }
        this._music    = null;
        this._musicKey = null;
    }

    pauseMusic()  { if (this._music) this._music.pause(); }
    resumeMusic() { if (this._music) this._music.play().catch(()=>{}); }

    setMusicVol(v) {
        this.musicVol = Math.max(0, Math.min(1, v));
        if (this._music) this._music.volume = this.musicVol;
    }
    setSfxVol(v) { this.sfxVol = Math.max(0, Math.min(1, v)); }

    play(key) {
        const src = this._sfx[key];
        if (!src) return;
        const clone = src.cloneNode();
        clone.volume = this.sfxVol;
        clone.play().catch(()=>{});
    }
}

// ─────────────────────────────────────────────
// GAME
// ─────────────────────────────────────────────
class Game {
    constructor(canvas) {
        this.canvas=canvas;
        this.ctx=canvas.getContext('2d');
        canvas.width=CW; canvas.height=CH;

        this.assets=new AssetLoader();
        this.assets.loadAll();
        window._gameAssets=this.assets;

        this.state=GS.TITLE;
        this.score=0;
        this.frame=0;

        this.input=new InputManager(canvas);
        this.particles=new ParticleSystem();
        this.parallax=new ParallaxBackground(STAGE_THEMES[0]);
        this.hud=new HUD();
        this.audio=new AudioManager();
        this._pauseOpt=0;
        this.highScores=new HighScoreManager();
        this._nameChars=[0,0,0]; // indices into HS_CHARS
        this._nameSlot=0;
        this.currentStage=0;
        this._stageAnnounceTimer=0;

        this._initLevel();
        this._loop=this._loop.bind(this);
        requestAnimationFrame(this._loop);
    }

    _initLevel() {
        this.currentStage=0;
        this._stageAnnounceTimer=300;
        this.stageTimer=0;
        this.retries=5;
        this.bossExpTimer=0;
        this._stageClearTimer=0;
        this._stageClearShipX=100; this._stageClearShipY=CH/2; this._stageClearShipVX=2;
        this._deathTimer=0;
        this._continueTimer=0;
        this.terrain=new TerrainManager();
        this.player=new Player();
        this.waveManager=new WaveManager();
        this.enemies=[];
        this.capsules=[]; this.energyPickups=[];
        this.bosses=[];
        this.bossSpawned=false;
        this.bossDefeated=false;
        this.victoryTimer=0;
        this.score=0;
        this._gameOverSoundPlayed=false;
        this._victorySoundPlayed=false;
        this.rescueCooldown=0;
    }

    _initStageLevel() {
        this._stageAnnounceTimer=300;
        this.stageTimer=0;
        this.bossExpTimer=0;
        this._stageClearTimer=0;
        this._deathTimer=0;
        this.terrain=new TerrainManager();
        this.waveManager=new WaveManager();
        this.enemies=[];
        this.capsules=[]; this.energyPickups=[];
        this.bosses=[];
        this.bossSpawned=false;
        this.bossDefeated=false;
        this.victoryTimer=0;
        this._gameOverSoundPlayed=false;
        this._victorySoundPlayed=false;
        this.rescueCooldown=0;
    }

    _setupStageMusic() {
        this.audio.playMusic(STAGE_TRACKS[this.currentStage % STAGE_TRACKS.length]);
    }

    _advanceStage() {
        this.currentStage++;
        this._initStageLevel();
        this._setupStageMusic();
        this.parallax.setTheme(STAGE_THEMES[this.currentStage % STAGE_THEMES.length]);
    }

    _continueGame() {
        this.retries--;
        this._initStageLevel();
        this._setupStageMusic();
        this.player.dead=false;
        this.player.energy=this.player.maxEnergy;
        this.player.invTimer=120;
        this._deathTimer=0;
        this._gameOverSoundPlayed=false;
    }

    // ── Update ──
    _update() {
        this.frame++;
        // Parallax scrolls with terrain; slows to a drift during boss fight
        const bgSpeed = this.bossDefeated ? 0 : this.bossSpawned ? 0.3 : 1;
        this.parallax.update(bgSpeed);

        const isLastStage=this.currentStage===TOTAL_STAGES-1;

        if(!this.bossDefeated) this.terrain.update();

        // Loop terrain if it runs out before boss spawns
        if(!this.bossSpawned && this.terrain.progress>=0.98){
            this.terrain.scrollX=0;
            this.terrain._build();
            this.waveManager=new WaveManager();
        }

        // Stage timer (only counts while enemies are still spawning)
        if(!this.bossSpawned) this.stageTimer++;

        // Enemy waves
        if(!this.bossSpawned){
            const newE=this.waveManager.update(this.enemies,this.terrain,this.terrain.progress);
            this.enemies.push(...newE);
        }

        // Boss spawn — every stage, time-based
        if(!this.bossSpawned && this.stageTimer>=BOSS_SPAWN_TIME){
            this.bossSpawned=true;
            const bconf=STAGE_BOSS_CONFIG[this.currentStage]||[{type:'stage',defIdx:0}];
            bconf.forEach(bc=>{
                const y=CH/2+(bc.yOff||0);
                const xOff=bc.xOff||0;
                const b=bc.type==='big' ? new Boss(y) : new StageBoss(bc.defIdx, y);
                b.x+=xOff; b.targetX+=0; // entry x is already CW+220+xOff
                b.x=CW+220+xOff;
                this.bosses.push(b);
            });
            this.audio.play('boss_intro');
        }

        // Player
        this.player.update(this.input, this.terrain, this.audio);

        // Rescue drones — spawn when player is below 50% energy
        if(this.rescueCooldown>0) this.rescueCooldown--;
        if( this.player.alive &&
            this.player.energy < this.player.maxEnergy * 0.5 &&
            this.rescueCooldown===0 )
        {
            const count=3;
            for(let i=0;i<count;i++){
                const margin=40;
                const minY=margin, maxY=CH-margin;
                const y=minY+Math.random()*(maxY-minY);
                this.enemies.push(new RescueDrone(CW+30+i*40, y));
            }
            this.rescueCooldown=600; // ~10 s before next rescue wave
        }

        // Enemies
        this.enemies.forEach(e=>{
            if(e.type==='turret'||e.type==='ground'||e.type==='moai') e.update(this.player.x,this.player.y,this.terrain.speed);
            else e.update(this.player.x,this.player.y);
        });
        this.enemies=this.enemies.filter(e=>!e.dead);

        // Boss
        this.bosses.forEach(b=>{
            b.laserFired=false;
            b.update(this.player.x,this.player.y);
            if(b.laserFired) this.audio.play('boss_sonic_gun');
        });

        // Capsules
        this.capsules.forEach(c=>c.update(this.terrain, this.player));
        this.capsules=this.capsules.filter(c=>!c.dead);
        this.energyPickups.forEach(e=>e.update(this.terrain, this.player));
        this.energyPickups=this.energyPickups.filter(e=>!e.dead);

        // Particles
        this.particles.update();

        // Activate power-up
        if(this.input.justPressed('activatePowerUp')){
            this.player.activate();
            this.audio.play('powerup_activate');
        }

        // Collisions
        this._collide();

        // State transitions
        if(this.player.dead){
            if(!this._gameOverSoundPlayed){
                this._gameOverSoundPlayed=true;
                this.audio.stopMusic();
                this.audio.playMusic('gameover');
                this._deathTimer=0;
            }
            this._deathTimer++;
            if(this._deathTimer===90){
                if(this.retries>0){
                    this.state=GS.CONTINUE;
                } else {
                    this.state=GS.GAME_OVER;
                }
            }
        }
        if(this.bossDefeated){
            this.bossExpTimer++;
            // Sustained explosion bursts across the boss body
            if(this.bossExpTimer<200 && this.bossExpTimer%10===0){
                const col=this.bossExpTimer%30===0?'#fff':this.bossExpTimer%20===0?'#0af':'#f80';
                const eb=this.bosses[Math.floor(this.bossExpTimer/10)%this.bosses.length];
                if(eb) this.particles.explode(eb.x+rand(-80,80), eb.y+rand(-55,55), col, 35, 5);
                if(this.bossExpTimer%20===0) this.audio.play('enemy_explode_big');
            }
            // Transition to stage clear screen after explosion
            if(this.bossExpTimer===200){
                this.audio.stopMusic();
                this.audio.play('stage_clear');
                this._stageClearTimer=0;
                this._stageClearShipX=this.player.x;
                this._stageClearShipY=this.player.y;
                this._stageClearShipVX=2;
                this.state=GS.STAGE_CLEAR;
            }
        }
    }

    _collide() {
        const p=this.player;
        if(p.dead) return;

        const killEnemy=(e)=>{
            this.score+=e.score;
            this.particles.explode(e.x,e.y,'#f80',20);
            if(e.dropCapsule()) this.capsules.push(new PowerCapsule(e.x,e.y));
            if(e.dropEnergy())  this.energyPickups.push(new EnergyPickup(e.x,e.y));
            if(e.type==='carrier') this.enemies.push(...e.ejectDrones());
            const sfx=(e.type==='heavy'||e.type==='carrier')?'enemy_explode_big':'enemy_explode_small';
            this.audio.play(sfx);
            e.dead=true;
        };

        // Player bullets vs enemies
        p.bullets.forEach(b=>{
            if(b.dead) return;
            this.enemies.forEach(e=>{
                if(e.dead) return;
                if(overlap(b.hb,e.hb)){
                    if(b.type!=='laser'&&b.type!=='plasma'&&b.type!=='wave') b.dead=true;
                    if(e.takeDmg(b.dmg)) killEnemy(e);
                }
            });
            // vs boss turrets + core
            this.bosses.forEach(boss=>{
                if(boss.dead||b.dead) return;
                boss.turrets.forEach((t,i)=>{
                    if(t.dead) return;
                    if(overlap(b.hb,boss.turretHb(t))){
                        if(b.type!=='laser'&&b.type!=='plasma'&&b.type!=='wave') b.dead=true;
                        if(boss.hitTurret(i,b.dmg)){
                            this.score+=500;
                            this.particles.explode(boss.x+t.dx,boss.y+t.dy,'#f80',15);
                            this.audio.play('boss_turret_destroyed');
                        }
                    }
                });
                if(!b.dead&&overlap(b.hb,boss.coreHb)){
                    if(b.type!=='laser'&&b.type!=='plasma'&&b.type!=='wave') b.dead=true;
                    const wasAlive=!boss.dead;
                    boss.hitCore(b.dmg);
                    this.audio.play('boss_hit');
                    if(wasAlive&&boss.dead) this.audio.play('boss_destroyed');
                    this._checkBossDead();
                }
            });
        });

        // Missiles vs enemies + boss
        p.missiles.forEach(m=>{
            if(m.dead) return;
            this.enemies.forEach(e=>{
                if(e.dead) return;
                if(overlap(m.hb,e.hb)){
                    m.dead=true;
                    if(e.takeDmg(m.dmg)) killEnemy(e);
                }
            });
            this.bosses.forEach(boss=>{
                if(boss.dead||m.dead) return;
                if(overlap(m.hb,boss.coreHb)){
                    m.dead=true;
                    const wasAlive=!boss.dead;
                    boss.hitCore(m.dmg);
                    if(wasAlive&&boss.dead) this.audio.play('boss_destroyed');
                    this._checkBossDead();
                }
            });
        });

        // Shield fireballs — block enemy bullets + damage enemies on contact
        p.shieldBalls.forEach(sb=>{
            this.enemies.forEach(e=>{
                if(e.dead) return;
                if(overlap(sb.hb,e.hb)) if(e.takeDmg(sb.dmg)) killEnemy(e);
                e.bullets.forEach(b=>{ if(!b.dead&&overlap(b.hb,sb.hb)){ b.dead=true; this._shieldHit(p); } });
            });
            this.bosses.forEach(boss=>{
                if(!boss.dead) boss.bullets.forEach(b=>{ if(!b.dead&&overlap(b.hb,sb.hb)){ b.dead=true; this._shieldHit(p); } });
            });
        });

        // Full shield — blocks all incoming fire + damages enemies on contact
        if(p.fullShield){
            const fs=p.fullShield;
            this.enemies.forEach(e=>{
                if(e.dead) return;
                if(overlap(fs.hb,e.hb)) if(e.takeDmg(fs.dmg)) killEnemy(e);
                e.bullets.forEach(b=>{ if(!b.dead&&overlap(b.hb,fs.hb)){ b.dead=true; this._shieldHit(p); } });
            });
            this.bosses.forEach(boss=>{
                if(!boss.dead) boss.bullets.forEach(b=>{ if(!b.dead&&overlap(b.hb,fs.hb)){ b.dead=true; this._shieldHit(p); } });
            });
        }

        // Enemy bullets vs player
        if(p.invTimer<=0){
            this.enemies.forEach(e=>{
                e.bullets.forEach(b=>{
                    if(b.dead) return;
                    if(overlap(b.hb,p.hb)){
                        b.dead=true;
                        this.particles.explode(p.x,p.y,'#f00',20);
                        this._playerHitSound(p);
                        p.die();
                    }
                });
                // Body collision
                if(!e.dead&&overlap(e.hb,p.hb)){
                    this.particles.explode(e.x,e.y,'#f80',20);
                    e.dead=true;
                    this.particles.explode(p.x,p.y,'#f00',20);
                    this._playerHitSound(p);
                    p.die();
                }
            });

            this.bosses.forEach(boss=>{
                boss.bullets.forEach(b=>{
                    if(b.dead) return;
                    if(overlap(b.hb,p.hb)){
                        b.dead=true;
                        this.particles.explode(p.x,p.y,'#f00',20);
                        this._playerHitSound(p);
                        p.die();
                    }
                });
            });
        }

        // Capsules vs player
        this.capsules.forEach(c=>{
            if(c.dead) return;
            if(overlap(c.hb,p.hb)){ c.dead=true; p.collectCapsule(); this.audio.play('capsule_collect'); }
        });

        // Energy pickups vs player
        this.energyPickups.forEach(e=>{
            if(e.dead) return;
            if(overlap(e.hb,p.hb)){ e.dead=true; p.restoreEnergy(e.restoreAmount); this.audio.play('capsule_collect'); }
        });
    }

    _checkBossDead() {
        if(this.bosses.length>0 && this.bosses.every(b=>b.dead) && !this.bossDefeated){
            this.bossDefeated=true;
            this.bossExpTimer=0;
            this.score+=this.bosses.reduce((s,b)=>s+b.score, 0);
            this.audio.play('boss_explode');
        }
    }

    _playerHitSound(p) {
        this.audio.play(p.energy <= p.hitDmg ? 'player_die' : 'player_hit');
    }

    _shieldHit(p) {
        this.audio.play('shield_block');
        p.shieldHp--;
        if(p.shieldHp<=0){
            p.shieldBalls=[];
            p.fullShield=null;
            p.shieldLevel=0;
            p.shieldHp=0;
            // flash to signal shield broke
            this.particles.explode(p.x,p.y,'#f80',12,3);
        }
    }

    // ── Draw ──
    _draw() {
        const ctx=this.ctx;
        ctx.fillStyle='#000010'; ctx.fillRect(0,0,CW,CH);
        this.parallax.draw(ctx);
        this.terrain.draw(ctx);
        this.capsules.forEach(c=>c.draw(ctx));
        this.energyPickups.forEach(e=>e.draw(ctx));
        this.enemies.forEach(e=>e.draw(ctx));
        this.bosses.forEach(b=>b.draw(ctx));
        this.player.draw(ctx);
        this.particles.draw(ctx);
        this.hud.draw(ctx, this.player, this.score);
        this._drawStageBar(ctx);
        this.input.drawTouchControls(ctx);
    }

    _drawStageAnnounce() {
        if(this._stageAnnounceTimer<=0) return;
        this._stageAnnounceTimer--;
        const fadeFrames=60;
        const alpha=this._stageAnnounceTimer<=fadeFrames
            ? this._stageAnnounceTimer/fadeFrames : 1;
        const stageNum=String(this.currentStage+1).padStart(2,'0');
        const ctx=this.ctx;
        ctx.save();
        ctx.globalAlpha=alpha;
        // Dark backing panel
        ctx.fillStyle='rgba(0,0,0,0.55)';
        ctx.fillRect(CW/2-200, CH/2-56, 400, 80);
        // Text
        ctx.shadowBlur=30; ctx.shadowColor='#0af';
        ctx.fillStyle='#fff'; ctx.font='bold 64px monospace'; ctx.textAlign='center';
        ctx.fillText(`STAGE ${stageNum}`, CW/2, CH/2+12);
        ctx.shadowBlur=0;
        ctx.restore();
    }

    _drawStageBar(ctx) {
        const prog     = Math.min(1, this.stageTimer / STAGE_DURATION);
        const stageNum = String(this.currentStage + 1).padStart(2, '0');

        const barX = 70, barY = 26, barW = CW - 140, barH = 6;

        // Stage label
        ctx.fillStyle = '#0af'; ctx.font = 'bold 9px monospace'; ctx.textAlign = 'right';
        ctx.fillText(`STAGE ${stageNum}`, barX - 5, barY + barH - 1);

        // Track background + border
        ctx.fillStyle = '#111';
        ctx.fillRect(barX, barY, barW, barH);
        ctx.strokeStyle = '#2a2a2a'; ctx.lineWidth = 1;
        ctx.strokeRect(barX, barY, barW, barH);

        // Elapsed fill
        ctx.fillStyle = 'rgba(0,170,255,0.22)';
        ctx.fillRect(barX, barY, barW * prog, barH);

        // Boss zone highlight (85–100%)
        ctx.fillStyle = 'rgba(180,0,0,0.25)';
        ctx.fillRect(barX + barW * 0.85, barY, barW * 0.15, barH);

        // Boss spawn marker at 85%
        const bx = barX + barW * 0.85;
        ctx.strokeStyle = '#f44'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(bx, barY - 3); ctx.lineTo(bx, barY + barH + 3); ctx.stroke();
        ctx.fillStyle = '#f44'; ctx.font = '7px monospace'; ctx.textAlign = 'left';
        ctx.fillText('BOSS', bx + 2, barY - 2);

        // Ship position marker (triangle + line)
        const mx = barX + barW * prog;
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(mx, barY - 4); ctx.lineTo(mx, barY + barH + 4); ctx.stroke();
        ctx.fillStyle = '#0af';
        ctx.beginPath();
        ctx.moveTo(mx - 4, barY - 5);
        ctx.lineTo(mx + 4, barY - 5);
        ctx.lineTo(mx, barY - 1);
        ctx.closePath(); ctx.fill();
    }

    _drawTitle() {
        const ctx=this.ctx;
        ctx.fillStyle='#000010'; ctx.fillRect(0,0,CW,CH);
        this.parallax.draw(ctx);

        // Title glow
        ctx.shadowBlur=30; ctx.shadowColor='#f00';
        ctx.fillStyle='#f00'; ctx.font='bold 70px monospace'; ctx.textAlign='center';
        ctx.fillText('NEMESIS',CW/2,CH/2-70);

        ctx.shadowColor='#ff0'; ctx.fillStyle='#ff0'; ctx.font='bold 22px monospace';
        ctx.fillText('GRADIUS TRIBUTE',CW/2,CH/2-28);
        ctx.shadowBlur=0;

        const blink=Math.floor(Date.now()/500)%2;
        ctx.fillStyle=blink?'#fff':'#777'; ctx.font='bold 15px monospace';
        ctx.fillText('PRESS  ENTER / START  TO PLAY',CW/2,CH/2+20);

        // Difficulty selector
        const diffLabels=['EASY','MEDIUM','HARD'];
        const diffColors=['#0f0','#ff0','#f44'];
        ctx.font='bold 13px monospace';
        const bw2=90, gap=14, totalW=(bw2+gap)*3-gap, startX=CW/2-totalW/2;
        // row 0 cursor arrow
        if(_titleMenuRow===0){
            ctx.fillStyle='#ff0'; ctx.font='bold 13px monospace'; ctx.textAlign='right';
            ctx.fillText('►', startX-6, CH/2+65);
        }
        for(let i=0;i<3;i++){
            const bx=startX+i*(bw2+gap);
            const sel=selectedDiffIdx===i;
            ctx.fillStyle=sel?diffColors[i]+'44':'rgba(0,0,0,0.5)';
            ctx.fillRect(bx,CH/2+42,bw2,28);
            ctx.strokeStyle=sel?diffColors[i]:'#555';
            ctx.lineWidth=sel?2:1;
            ctx.strokeRect(bx,CH/2+42,bw2,28);
            ctx.fillStyle=sel?diffColors[i]:'#666';
            ctx.textAlign='center';
            ctx.fillText(diffLabels[i],bx+bw2/2,CH/2+63);
            ctx.font='bold 13px monospace';
        }
        ctx.lineWidth=1;

        // Volume controls
        const volLabels=['MUSIC VOL','FX VOL'];
        const volVals=[this.audio.musicVol, this.audio.sfxVol];
        const barW=160, barH=14, barX=CW/2-barW/2;
        for(let vi=0;vi<2;vi++){
            const row=vi+1; // rows 1 and 2
            const vy=CH/2+96+vi*28;
            const sel=_titleMenuRow===row;
            ctx.fillStyle=sel?'#ff0':'#888'; ctx.font=(sel?'bold ':'')+'11px monospace';
            ctx.textAlign='right';
            ctx.fillText(volLabels[vi]+':', barX-8, vy+11);
            // bar background
            ctx.fillStyle='#222'; ctx.fillRect(barX, vy, barW, barH);
            ctx.strokeStyle=sel?'#ff0':'#555'; ctx.lineWidth=sel?2:1;
            ctx.strokeRect(barX, vy, barW, barH);
            // fill
            const fillW=Math.round(barW*volVals[vi]);
            ctx.fillStyle=sel?'#ff0':'#0af';
            ctx.fillRect(barX, vy, fillW, barH);
            // pct label
            ctx.fillStyle=sel?'#000':'#fff'; ctx.font='bold 10px monospace';
            ctx.textAlign='center';
            ctx.fillText(Math.round(volVals[vi]*100)+'%', barX+barW/2, vy+11);
        }
        ctx.lineWidth=1;

        // Music player row
        {
            const sel  = _titleMenuRow === 3;
            const vy   = CH/2 + 148;
            const track = MUSIC_PLAYER_TRACKS[_titleMusicIdx];
            const n     = MUSIC_PLAYER_TRACKS.length;
            ctx.fillStyle = sel ? '#ff0' : '#888';
            ctx.font = (sel ? 'bold ' : '') + '11px monospace';
            ctx.textAlign = 'right';
            ctx.fillText('MUSIC:', barX - 8, vy + 11);
            // Player bar background
            ctx.fillStyle = '#111'; ctx.fillRect(barX, vy, barW, barH);
            ctx.strokeStyle = sel ? '#ff0' : '#555'; ctx.lineWidth = sel ? 2 : 1;
            ctx.strokeRect(barX, vy, barW, barH);
            // Progress fill (track position within track list)
            ctx.fillStyle = sel ? '#c80' : '#640';
            ctx.fillRect(barX, vy, barW * (_titleMusicIdx / (n - 1)), barH);
            // Track name
            ctx.fillStyle = sel ? '#000' : '#fff'; ctx.font = 'bold 10px monospace';
            ctx.textAlign = 'center';
            ctx.fillText(`◄  ${track.label}  (${_titleMusicIdx+1}/${n})  ►`, barX + barW/2, vy + 11);
            ctx.lineWidth = 1;
            // Animated note when playing
            if(sel){
                const beat = Math.floor(Date.now() / 300) % 4;
                ctx.fillStyle = '#ff0'; ctx.font = '14px monospace'; ctx.textAlign = 'left';
                ctx.fillText(['♩','♪','♫','♬'][beat], barX - 28, vy + 12);
            }
        }

        ctx.fillStyle='#666'; ctx.font='11px monospace'; ctx.textAlign='center';
        ctx.fillText('▲ ▼ / W S  change row   ◄ ► or A/D  adjust',CW/2,CH/2+175);

        ctx.fillStyle='#888'; ctx.font='11px monospace';
        const lines=[
            'KEYBOARD: ARROWS/WASD=Move  SPACE=Fire  CTRL=Missile  SHIFT=PowerUp  P=Pause',
            'GAMEPAD:  Left Stick=Move   X=Fire   ○=Missile   □=PowerUp   OPTIONS=Pause',
            'Collect RED CAPSULES → advance power bar → activate with SHIFT / □'
        ];
        lines.forEach((l,i)=>ctx.fillText(l,CW/2,CH/2+176+i*16));

        // Background preview indicator (O/P keys)
        const themeName = ALL_PREVIEW_THEMES[_titleBgIdx].toUpperCase();
        const themeIdx  = _titleBgIdx + 1;
        ctx.fillStyle='rgba(0,0,0,0.5)';
        ctx.fillRect(CW-164, CH-30, 160, 22);
        ctx.fillStyle='#0af'; ctx.font='bold 11px monospace'; ctx.textAlign='right';
        ctx.fillText(`[/] ◄ ${themeName} (${themeIdx}/${ALL_PREVIEW_THEMES.length}) ► [*]`, CW-6, CH-14);

        ctx.fillStyle='#0af'; ctx.font='10px monospace'; ctx.textAlign='center';
        ctx.fillText('NEMESIS v1.0  –  HTML5 Canvas',CW/2,CH-10);

        // On touch devices show a tap-to-start hint and the fire button
        if(this.input._isTouchDevice){
            const blink=Math.floor(Date.now()/600)%2;
            ctx.globalAlpha=blink?0.9:0.4;
            ctx.fillStyle='#ff0'; ctx.font='bold 14px monospace'; ctx.textAlign='center';
            ctx.fillText('TAP  FIRE  TO START',CW/2,CH/2+46);
            ctx.globalAlpha=1;
            this.input.drawTouchControls(ctx);
        }
    }

    _drawStageClear() {
        const ctx=this.ctx;
        // Deep space background
        ctx.fillStyle='#000010'; ctx.fillRect(0,0,CW,CH);
        this.parallax.draw(ctx);

        // Horizontal speed lines (deterministic per line index)
        ctx.lineWidth=1;
        for(let i=0;i<30;i++){
            const y=10+i*(CH/30)+(i%3)*8;
            const speed=8+i%5*4;
            const x=CW-((this._stageClearTimer*speed+i*173)%(CW+320));
            const len=60+i%6*35;
            const alpha=0.08+(i%4)*0.06;
            ctx.globalAlpha=alpha; ctx.strokeStyle='#fff';
            ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(x+len,y); ctx.stroke();
        }
        ctx.globalAlpha=1; ctx.lineWidth=1;

        // Ship flying right with engine glow
        const sx=this._stageClearShipX, sy=this._stageClearShipY;
        const shipImg=window._gameAssets&&window._gameAssets.get('player_ship');
        ctx.save(); ctx.translate(sx,sy);
        ctx.shadowBlur=30; ctx.shadowColor='#0af';
        if(shipImg){ ctx.drawImage(shipImg,-17,-10,34,20); }
        else {
            ctx.fillStyle='#4af';
            ctx.beginPath(); ctx.moveTo(17,0); ctx.lineTo(-17,-10); ctx.lineTo(-10,0); ctx.lineTo(-17,10); ctx.closePath(); ctx.fill();
        }
        // Engine exhaust trail
        ctx.shadowColor='#f80'; ctx.shadowBlur=20;
        for(let i=1;i<=5;i++){
            const tx=-17-i*14, ta=0.25-i*0.045;
            ctx.globalAlpha=ta; ctx.fillStyle='#f80';
            ctx.beginPath(); ctx.arc(tx,0,6-i,0,Math.PI*2); ctx.fill();
        }
        ctx.globalAlpha=1; ctx.shadowBlur=0; ctx.restore();

        // Stage clear text (fades in over first 40 frames)
        const fade=Math.min(1, this._stageClearTimer/40);
        ctx.globalAlpha=fade; ctx.textAlign='center';
        ctx.shadowBlur=24; ctx.shadowColor='#0f0';
        ctx.fillStyle='#0f0'; ctx.font='bold 48px monospace';
        ctx.fillText('STAGE CLEAR', CW/2, CH/2-30);
        ctx.shadowBlur=0;
        ctx.fillStyle='#fff'; ctx.font='bold 20px monospace';
        ctx.fillText(`STAGE ${String(this.currentStage+1).padStart(2,'0')} COMPLETE`, CW/2, CH/2+16);
        if(this.currentStage<TOTAL_STAGES-1){
            const blink=Math.floor(Date.now()/500)%2;
            ctx.fillStyle=blink?'#ff0':'#888'; ctx.font='16px monospace';
            ctx.fillText(`NEXT: STAGE ${String(this.currentStage+2).padStart(2,'0')}`, CW/2, CH/2+50);
        }
        ctx.globalAlpha=1; ctx.shadowBlur=0;
    }

    _drawContinue() {
        this._draw();
        const ctx=this.ctx;
        ctx.fillStyle='rgba(0,0,0,0.75)'; ctx.fillRect(0,0,CW,CH);

        ctx.shadowBlur=22; ctx.shadowColor='#f80';
        ctx.fillStyle='#f80'; ctx.font='bold 58px monospace'; ctx.textAlign='center';
        ctx.fillText('CONTINUE?', CW/2, CH/2-60);
        ctx.shadowBlur=0;

        // Countdown number
        const secs=Math.max(0, 10-Math.floor(this._continueTimer/60));
        const pulse=0.85+0.15*Math.sin(Date.now()/120);
        ctx.save(); ctx.translate(CW/2, CH/2+10); ctx.scale(pulse,pulse);
        ctx.fillStyle=secs<=3?'#f44':'#fff'; ctx.font='bold 80px monospace'; ctx.textAlign='center';
        ctx.fillText(String(secs), 0, 0);
        ctx.restore();

        // Retries
        ctx.fillStyle='#0af'; ctx.font='bold 16px monospace'; ctx.textAlign='center';
        ctx.fillText(`RETRIES REMAINING: ${this.retries}`, CW/2, CH/2+80);
        const blink=Math.floor(Date.now()/400)%2;
        ctx.fillStyle=blink?'#fff':'#777'; ctx.font='15px monospace';
        ctx.fillText('PRESS FIRE / ENTER TO CONTINUE', CW/2, CH/2+110);
        ctx.fillStyle='#555'; ctx.font='12px monospace';
        ctx.fillText('Score and stage progress are kept', CW/2, CH/2+132);
    }

    _drawGameOver() {
        this._draw();
        const ctx=this.ctx;
        ctx.fillStyle='rgba(0,0,0,0.65)'; ctx.fillRect(0,0,CW,CH);
        ctx.shadowBlur=22; ctx.shadowColor='#f00';
        ctx.fillStyle='#f00'; ctx.font='bold 60px monospace'; ctx.textAlign='center';
        ctx.fillText('GAME OVER',CW/2,CH/2-20);
        ctx.shadowBlur=0;
        ctx.fillStyle='#fff'; ctx.font='20px monospace';
        ctx.fillText(`FINAL SCORE: ${this.score}`,CW/2,CH/2+22);
        ctx.fillStyle='#888'; ctx.font='14px monospace';
        ctx.fillText('NO MORE RETRIES',CW/2,CH/2+48);
        const blink=Math.floor(Date.now()/500)%2;
        ctx.fillStyle=blink?'#fff':'#666'; ctx.font='15px monospace';
        ctx.fillText('PRESS ENTER TO RETURN TO TITLE',CW/2,CH/2+74);
    }

    _drawVictory() {
        this._draw();
        const ctx=this.ctx;
        ctx.fillStyle='rgba(0,0,0,0.65)'; ctx.fillRect(0,0,CW,CH);
        ctx.shadowBlur=22; ctx.shadowColor='#0f0';
        ctx.fillStyle='#0f0'; ctx.font='bold 48px monospace'; ctx.textAlign='center';
        ctx.fillText('STAGE COMPLETE!',CW/2,CH/2-20);
        ctx.shadowBlur=0;
        ctx.fillStyle='#ff0'; ctx.font='22px monospace';
        ctx.fillText(`SCORE: ${this.score}`,CW/2,CH/2+22);
        const blink=Math.floor(Date.now()/500)%2;
        ctx.fillStyle=blink?'#fff':'#666'; ctx.font='15px monospace';
        ctx.fillText('PRESS ENTER TO RETURN TO TITLE',CW/2,CH/2+56);
    }

    _drawNameEntry() {
        const ctx=this.ctx;
        ctx.fillStyle='rgba(0,0,0,0.82)'; ctx.fillRect(0,0,CW,CH);
        ctx.shadowBlur=18; ctx.shadowColor='#ff0';
        ctx.fillStyle='#ff0'; ctx.font='bold 38px monospace'; ctx.textAlign='center';
        ctx.fillText('NEW HIGH SCORE!',CW/2,CH/2-100);
        ctx.shadowBlur=0;
        ctx.fillStyle='#fff'; ctx.font='22px monospace';
        ctx.fillText(`SCORE: ${this.score}`,CW/2,CH/2-58);
        ctx.fillStyle='#aaa'; ctx.font='16px monospace';
        ctx.fillText('ENTER YOUR NAME',CW/2,CH/2-18);

        // Character slots
        const slotW=56, gap=16, startX=CW/2-(slotW*3+gap*2)/2;
        this._nameChars.forEach((ci,i)=>{
            const x=startX+i*(slotW+gap), y=CH/2+10;
            const selected=i===this._nameSlot;
            ctx.fillStyle=selected?'#ff0':'#333';
            ctx.fillRect(x,y,slotW,slotW);
            ctx.strokeStyle=selected?'#fff':'#555';
            ctx.lineWidth=selected?2:1;
            ctx.strokeRect(x,y,slotW,slotW);
            ctx.fillStyle=selected?'#000':'#fff';
            ctx.font='bold 32px monospace'; ctx.textAlign='center';
            ctx.fillText(HS_CHARS[ci],x+slotW/2,y+slotW/2+11);
            if(selected){
                const blink=Math.floor(Date.now()/300)%2;
                if(blink){ ctx.fillStyle='#ff0'; ctx.font='14px monospace';
                    ctx.fillText('▲',x+slotW/2,y-6);
                    ctx.fillText('▼',x+slotW/2,y+slotW+14); }
            }
        });

        ctx.fillStyle='#666'; ctx.font='13px monospace'; ctx.textAlign='center';
        ctx.fillText('LEFT / RIGHT  select slot     UP / DOWN  change letter     ENTER  confirm',CW/2,CH/2+110);
    }

    _drawHighScores() {
        const ctx=this.ctx;
        ctx.fillStyle='#000'; ctx.fillRect(0,0,CW,CH);
        ctx.shadowBlur=18; ctx.shadowColor='#0af';
        ctx.fillStyle='#0af'; ctx.font='bold 36px monospace'; ctx.textAlign='center';
        ctx.fillText('HIGH SCORES',CW/2,54);
        ctx.shadowBlur=0;

        const scores=this.highScores.scores;
        if(scores.length===0){
            ctx.fillStyle='#555'; ctx.font='18px monospace';
            ctx.fillText('NO SCORES YET',CW/2,CH/2);
        } else {
            scores.forEach((entry,i)=>{
                const y=104+i*36;
                const isNew=(entry._new===true);
                ctx.fillStyle=i===0?'#ff0':isNew?'#0f0':'#ccc';
                ctx.font=(i===0||isNew?'bold ':'')+'18px monospace';
                ctx.textAlign='right';
                ctx.fillText(`${String(i+1).padStart(2,' ')}.`,CW/2-120,y);
                ctx.textAlign='left';
                ctx.fillText(entry.name,CW/2-100,y);
                ctx.textAlign='right';
                ctx.fillText(String(entry.score).padStart(8,'0'),CW/2+180,y);
            });
        }

        const blink=Math.floor(Date.now()/500)%2;
        ctx.fillStyle=blink?'#fff':'#444'; ctx.font='14px monospace'; ctx.textAlign='center';
        ctx.fillText('PRESS ENTER TO CONTINUE',CW/2,CH-28);
    }

    // ── Main loop ──
    _loop() {
        this.input.update();

        switch(this.state){
            case GS.TITLE:
                // Only enforce menu music when not previewing via the music player row
                if(_titleMenuRow !== 3) this.audio.playMusic('menu');
                this.parallax.update(0.4);
                this._drawTitle();
                // / or L1 = prev bg,  * or R1 = next bg (preview only)
                if(this.input.justKey('Slash') || this.input.justButton(4)){
                    _titleBgIdx = (_titleBgIdx + ALL_PREVIEW_THEMES.length - 1) % ALL_PREVIEW_THEMES.length;
                    this.parallax.setTheme(ALL_PREVIEW_THEMES[_titleBgIdx]);
                    this.audio.play('menu_change');
                }
                if(this.input.justKey('NumpadMultiply') || this.input.justKey('Digit8') || this.input.justButton(5)){
                    _titleBgIdx = (_titleBgIdx + 1) % ALL_PREVIEW_THEMES.length;
                    this.parallax.setTheme(ALL_PREVIEW_THEMES[_titleBgIdx]);
                    this.audio.play('menu_change');
                }
                if(this.input.justMovedUp()){
                    const prev = _titleMenuRow;
                    _titleMenuRow = (_titleMenuRow + 3) % 4;
                    if(prev === 3) this.audio.playMusic('menu'); // leaving player → restore
                    this.audio.play('menu_change');
                }
                if(this.input.justMovedDown()){
                    _titleMenuRow = (_titleMenuRow + 1) % 4;
                    if(_titleMenuRow === 3){
                        // Entering music player — play selected track immediately
                        this.audio.playMusic(MUSIC_PLAYER_TRACKS[_titleMusicIdx].key);
                    }
                    this.audio.play('menu_change');
                }
                if(_titleMenuRow===0){
                    if(this.input.justMovedLeft())  { selectedDiffIdx=(selectedDiffIdx+2)%3; this.audio.play('menu_change'); }
                    if(this.input.justMovedRight()) { selectedDiffIdx=(selectedDiffIdx+1)%3; this.audio.play('menu_change'); }
                } else if(_titleMenuRow===1){
                    if(this.input.justMovedLeft())  { this.audio.setMusicVol(this.audio.musicVol-0.05); this.audio.play('menu_change'); }
                    if(this.input.justMovedRight()) { this.audio.setMusicVol(this.audio.musicVol+0.05); this.audio.play('menu_change'); }
                } else if(_titleMenuRow===2){
                    if(this.input.justMovedLeft())  { this.audio.setSfxVol(this.audio.sfxVol-0.05); this.audio.play('menu_change'); }
                    if(this.input.justMovedRight()) { this.audio.setSfxVol(this.audio.sfxVol+0.05); this.audio.play('menu_change'); }
                } else {
                    // Row 3 — music player: cycle and auto-play
                    if(this.input.justMovedLeft()){
                        _titleMusicIdx = (_titleMusicIdx + MUSIC_PLAYER_TRACKS.length - 1) % MUSIC_PLAYER_TRACKS.length;
                        this.audio.playMusic(MUSIC_PLAYER_TRACKS[_titleMusicIdx].key);
                        this.audio.play('menu_change');
                    }
                    if(this.input.justMovedRight()){
                        _titleMusicIdx = (_titleMusicIdx + 1) % MUSIC_PLAYER_TRACKS.length;
                        this.audio.playMusic(MUSIC_PLAYER_TRACKS[_titleMusicIdx].key);
                        this.audio.play('menu_change');
                    }
                }
                if(this.input.justPressed('fire') || this.input.justPressed('pause')){
                    DIFF_SCALE=DIFF_SCALES[selectedDiffIdx];
                    this._initLevel();
                    this._setupStageMusic();
                    this.parallax.setTheme(STAGE_THEMES[0]);
                    this.state=GS.PLAYING;
                }
                break;

            case GS.PLAYING:
                this._update();
                this._draw();
                this._drawStageAnnounce();
                if(this.input.justPressed('pause')){
                    this.audio.pauseMusic();
                    this.audio.play('pause');
                    this.state=GS.PAUSED;
                }
                break;

            case GS.PAUSED:
                this._draw();
                {
                    const ctx=this.ctx;
                    // rows: 0=CONTINUE 1=MAIN MENU 2=MUSIC VOL 3=FX VOL
                    if(this.input.justMovedUp())   this._pauseOpt=(this._pauseOpt+3)%4;
                    if(this.input.justMovedDown())  this._pauseOpt=(this._pauseOpt+1)%4;
                    if(this._pauseOpt===2){
                        if(this.input.justMovedLeft())  this.audio.setMusicVol(this.audio.musicVol-0.05);
                        if(this.input.justMovedRight()) this.audio.setMusicVol(this.audio.musicVol+0.05);
                    }
                    if(this._pauseOpt===3){
                        if(this.input.justMovedLeft())  this.audio.setSfxVol(this.audio.sfxVol-0.05);
                        if(this.input.justMovedRight()) this.audio.setSfxVol(this.audio.sfxVol+0.05);
                    }

                    ctx.fillStyle='rgba(0,0,0,0.65)'; ctx.fillRect(0,0,CW,CH);
                    ctx.shadowBlur=16; ctx.shadowColor='#ff0';
                    ctx.fillStyle='#ff0'; ctx.font='bold 52px monospace'; ctx.textAlign='center';
                    ctx.fillText('PAUSED',CW/2,CH/2-60);
                    ctx.shadowBlur=0;

                    // CONTINUE / MAIN MENU
                    ['CONTINUE','MAIN MENU'].forEach((label,i)=>{
                        const sel=this._pauseOpt===i;
                        ctx.fillStyle=sel?'#ff0':'#888';
                        ctx.font=(sel?'bold ':'')+'20px monospace';
                        ctx.fillText((sel?'► ':'')+label+(sel?' ◄':''), CW/2, CH/2+i*40);
                    });

                    // Volume bars
                    const volLabels=['MUSIC VOL','FX VOL'];
                    const volVals=[this.audio.musicVol, this.audio.sfxVol];
                    const barW=160, barH=14, barX=CW/2-barW/2;
                    for(let vi=0;vi<2;vi++){
                        const row=vi+2;
                        const vy=CH/2+88+vi*30;
                        const sel=this._pauseOpt===row;
                        ctx.fillStyle=sel?'#ff0':'#888';
                        ctx.font=(sel?'bold ':'')+'11px monospace';
                        ctx.textAlign='right';
                        ctx.fillText((sel?'► ':'')+volLabels[vi]+':', barX-6, vy+11);
                        ctx.fillStyle='#222'; ctx.fillRect(barX,vy,barW,barH);
                        ctx.strokeStyle=sel?'#ff0':'#555'; ctx.lineWidth=sel?2:1;
                        ctx.strokeRect(barX,vy,barW,barH);
                        const fillW=Math.round(barW*volVals[vi]);
                        ctx.fillStyle=sel?'#ff0':'#0af';
                        ctx.fillRect(barX,vy,fillW,barH);
                        ctx.fillStyle=sel?'#000':'#fff'; ctx.font='bold 10px monospace';
                        ctx.textAlign='center';
                        ctx.fillText(Math.round(volVals[vi]*100)+'%', barX+barW/2, vy+11);
                    }
                    ctx.lineWidth=1;

                    ctx.fillStyle='#555'; ctx.font='12px monospace'; ctx.textAlign='center';
                    ctx.fillText('▲ ▼  select    ◄ ►  adjust volume    ENTER / P  confirm',CW/2,CH/2+162);

                    if(this.input.justPressed('pause')||this.input.justPressed('fire')){
                        if(this._pauseOpt===0){
                            this.audio.resumeMusic();
                            this.audio.play('pause');
                            this.state=GS.PLAYING;
                        } else if(this._pauseOpt===1){
                            this.audio.stopMusic();
                            this.audio.playMusic('menu');
                            this._pauseOpt=0;
                            _titleMenuRow=0;
                            this.state=GS.TITLE;
                        }
                        // rows 2/3 are volume — confirm does nothing extra
                    }
                }
                break;

            case GS.GAME_OVER:
                this._drawGameOver();
                if(this.input.justPressed('pause')||this.input.justPressed('fire')){
                    this.audio.stopMusic();
                    this._nameChars=[0,0,0]; this._nameSlot=0;
                    this.state=this.highScores.qualifies(this.score)?GS.NAME_ENTRY:GS.HIGH_SCORES;
                }
                break;

            case GS.VICTORY:
                this._drawVictory();
                if(this.input.justPressed('pause')||this.input.justPressed('fire')){
                    this.audio.stopMusic();
                    this._nameChars=[0,0,0]; this._nameSlot=0;
                    this.state=this.highScores.qualifies(this.score)?GS.NAME_ENTRY:GS.HIGH_SCORES;
                }
                break;

            case GS.NAME_ENTRY:
                this.audio.playMusic('hiscores');
                this._drawNameEntry();
                if(this.input.justMovedLeft())  this._nameSlot=Math.max(0,this._nameSlot-1);
                if(this.input.justMovedRight()) this._nameSlot=Math.min(2,this._nameSlot+1);
                if(this.input.justMovedUp())    this._nameChars[this._nameSlot]=(this._nameChars[this._nameSlot]+HS_CHARS.length-1)%HS_CHARS.length;
                if(this.input.justMovedDown())  this._nameChars[this._nameSlot]=(this._nameChars[this._nameSlot]+1)%HS_CHARS.length;
                if(this.input.justPressed('pause')||this.input.justPressed('fire')){
                    const name=this._nameChars.map(i=>HS_CHARS[i]).join('');
                    const entry={ name, score:this.score, _new:true };
                    this.highScores.scores.push(entry);
                    this.highScores.scores.sort((a,b)=>b.score-a.score);
                    this.highScores.scores=this.highScores.scores.slice(0,HS_MAX);
                    localStorage.setItem(HS_KEY,JSON.stringify(this.highScores.scores.map(e=>({name:e.name,score:e.score}))));
                    this.state=GS.HIGH_SCORES;
                }
                break;

            case GS.HIGH_SCORES:
                this.audio.playMusic('hiscores');
                this._drawHighScores();
                if(this.input.justPressed('pause')||this.input.justPressed('fire')){
                    this.highScores.scores.forEach(e=>delete e._new);
                    this.audio.playMusic('menu');
                    this.state=GS.TITLE;
                }
                break;

            case GS.STAGE_CLEAR:
                this._stageClearTimer++;
                // Accelerate ship off screen — ramp parallax speed with ship warp
                this._stageClearShipVX=Math.min(this._stageClearShipVX+0.35, 28);
                this._stageClearShipX+=this._stageClearShipVX;
                this.parallax.update(Math.min(this._stageClearShipVX * 0.15, 2.5));
                this._drawStageClear();
                if(this._stageClearTimer>260){
                    const isLast=this.currentStage===TOTAL_STAGES-1;
                    if(isLast){ this.state=GS.VICTORY; }
                    else { this._advanceStage(); this.state=GS.PLAYING; }
                }
                break;

            case GS.CONTINUE:
                this._continueTimer=(this._continueTimer||0)+1;
                this._drawContinue();
                if(this.input.justPressed('fire')||this.input.justPressed('pause')){
                    this._continueGame();
                    this._continueTimer=0;
                    this.state=GS.PLAYING;
                }
                if(this._continueTimer>600){
                    this._continueTimer=0;
                    this.state=GS.GAME_OVER;
                }
                break;
        }

        requestAnimationFrame(this._loop);
    }
}

// ─────────────────────────────────────────────
// BOOT
// ─────────────────────────────────────────────
window.addEventListener('load', () => {
    const canvas = document.getElementById('gameCanvas');
    new Game(canvas);
});
