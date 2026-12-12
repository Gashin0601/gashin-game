import pyxel
import random
import math
from pathlib import Path
from enum import Enum, auto
from PIL import Image
import pygame.mixer

# =============================================================================
# 設定
# =============================================================================
SCREEN_WIDTH = 256
SCREEN_HEIGHT = 256
FPS = 30
DISPLAY_SCALE = 3

# ゲーム状態
class GameState(Enum):
    TITLE = auto()
    RULE = auto()
    PLAYING = auto()
    GAMEOVER = auto()
    CLEAR = auto()

# モグラ状態
class MoleState(Enum):
    HIDDEN = auto()
    APPEARING = auto()
    VISIBLE = auto()
    DISAPPEARING = auto()
    HIT = auto()

# 人物設定
MOLE_TYPES = {
    "kitasato": {"value": 1000},
    "tsuda": {"value": 5000},
    "shibusawa": {"value": 10000},
    "fukuzawa": {"value": -1},
}

FUKUZAWA_SPAWN_RATE = 0.25
MOLE_SCALE_SPEED = 0.1
MOLE_HIDE_OFFSET = 60
MOLE_VISIBLE_MIN = 30
MOLE_VISIBLE_MAX = 90

# 穴設定
HOLE_POSITIONS = [
    (40, 200),   # κ - K (北里)
    (96, 200),   # ε - E (津田)
    (155, 200),  # ι - I (渋沢)
    (215, 200),  # ο - O (福沢)
]
HOLE_KEYS = [pyxel.KEY_K, pyxel.KEY_E, pyxel.KEY_I, pyxel.KEY_O]
HOLE_KEY_NAMES = ["K", "E", "I", "O"]
HOLE_GREEK = ["κ", "ε", "ι", "ο"]

# キャラクター描画のY座標調整
CHARACTER_DRAW_OFFSET_Y = 38

# ゲームバランス
SPAWN_INTERVAL_MIN = 20
SPAWN_INTERVAL_MAX = 60
MAX_ACTIVE_MOLES = 3

# ゲームオーバー演出
GAMEOVER_PAGES = [
    ["創立者を叩いてしまった...！"],
    ["福沢諭吉先生（1835-1901）", "慶應義塾の創立者にして", "日本近代化の父"],
    ["「天は人の上に人を造らず", "人の下に人を造らず」"],
    ["...というわけで", "稼いだお金は全て没収です"],
]
MONEY_FALL_START_PAGE = 3

# UI用色定数
COL_BLACK = 0
COL_WHITE = 7
COL_RED = 8
COL_YELLOW = 14
COL_GRAY = 4
COL_DARK_BLUE = 15
COL_LIGHT_GREEN = 1
COL_SKY_BLUE = 2

COL_GRASS = COL_LIGHT_GREEN
COL_PEACH = 9
COL_LIGHT_GRAY = 3
COL_MID_GRAY = 5
COL_DARK_GRAY = 6
COL_SKIN = 9
COL_BROWN = 10
COL_DARK_BROWN = 11
COL_DARKER_BROWN = 12
COL_CYAN = 13
COL_BLUE = 15

def build_palette_from_images(image_paths):
    """画像から色を収集してパレットを構築"""
    ui_colors = [
        (0, 0, 0),
        (255, 255, 255),
        (255, 0, 0),
        (255, 255, 0),
        (0, 0, 139),
        (135, 206, 235),
        (100, 200, 100),
        (128, 128, 128),
        (144, 238, 144),
        (255, 0, 255),
    ]

    color_list = list(ui_colors)
    ui_color_set = set(ui_colors)

    image_colors = set()
    for path in image_paths:
        if Path(path).exists():
            img = Image.open(path).convert("RGBA")
            for y in range(img.height):
                for x in range(img.width):
                    r, g, b, a = img.getpixel((x, y))
                    if a >= 128:
                        if (r, g, b) not in ui_color_set:
                            image_colors.add((r, g, b))

    remaining_slots = 255 - len(color_list)
    image_color_list = list(image_colors)
    color_list.extend(image_color_list[:remaining_slots])

    return color_list

def setup_pyxel_palette(colors):
    """Pyxelパレットを設定"""
    color_to_index = {}
    palette_list = []
    for i, (r, g, b) in enumerate(colors[:255]):
        hex_color = (r << 16) | (g << 8) | b
        palette_list.append(hex_color)
        color_to_index[(r, g, b)] = i
    pyxel.colors.from_list(palette_list)
    return color_to_index

def find_closest_color(r, g, b, color_to_index):
    """最も近い色のインデックスを返す"""
    min_dist = float('inf')
    best_idx = 0
    for (cr, cg, cb), idx in color_to_index.items():
        dist = (r - cr)**2 + (g - cg)**2 + (b - cb)**2
        if dist < min_dist:
            min_dist = dist
            best_idx = idx
    return best_idx

def load_image_with_palette(img_bank, x, y, image_path, color_to_index, transparent_idx):
    """画像を読み込んでPyxelに書き込む"""
    img = Image.open(image_path).convert("RGBA")
    width, height = img.size

    for py in range(height):
        for px in range(width):
            r, g, b, a = img.getpixel((px, py))
            if a < 128:
                pyxel.images[img_bank].pset(x + px, y + py, transparent_idx)
                continue
            if (r, g, b) in color_to_index:
                col = color_to_index[(r, g, b)]
            else:
                col = find_closest_color(r, g, b, color_to_index)
            pyxel.images[img_bank].pset(x + px, y + py, col)

    return width, height

# 画像パス
ASSETS_DIR = Path(__file__).parent / "assets"

# お札サイズ
BILL_WIDTH = 20
BILL_HEIGHT = 12

# サウンドパス
SOUND_DIR = ASSETS_DIR / "sounds"
SOUND_FILE_HIT = SOUND_DIR / "hit.mp3"
SOUND_FILE_GAMEOVER = SOUND_DIR / "gameover.mp3"
SOUND_FILE_CLEAR = SOUND_DIR / "clear.mp3"
SOUND_FILE_START = SOUND_DIR / "start.mp3"
SOUND_FILE_BGM = SOUND_DIR / "bgm.mp3"
SOUND_FILE_MONEY_FALL = SOUND_DIR / "money_fall.mp3"

# 人物画像サイズ
PERSON_IMG_SIZES = {
    "kitasato": (38, 60),
    "tsuda": (35, 60),
    "shibusawa": (39, 60),
    "fukuzawa": (43, 60),
}

# =============================================================================
# HitEffect クラス
# =============================================================================
class HitEffect:
    def __init__(self, x, y, color):
        self.x = x
        self.y = y
        self.color = color
        self.timer = 0
        self.duration = 10
        self.stars = []
        for i in range(5):
            angle = (2 * math.pi / 5) * i + random.uniform(-0.3, 0.3)
            speed = random.uniform(2, 4)
            self.stars.append({
                "x": 0, "y": 0,
                "vx": math.cos(angle) * speed,
                "vy": math.sin(angle) * speed,
            })

    def update(self):
        self.timer += 1
        for star in self.stars:
            star["x"] += star["vx"]
            star["y"] += star["vy"]
            star["vy"] += 0.2

    def is_finished(self):
        return self.timer >= self.duration

    def draw(self):
        for star in self.stars:
            sx = int(self.x + star["x"])
            sy = int(self.y + star["y"])
            pyxel.circ(sx, sy, 2, self.color)


# =============================================================================
# Mole クラス
# =============================================================================
class Mole:
    def __init__(self, person_type, game):
        self.person_type = person_type
        self.game = game
        self.state = MoleState.HIDDEN
        self.scale = 0.0
        self.visible_timer = 0
        self.visible_duration = random.randint(MOLE_VISIBLE_MIN, MOLE_VISIBLE_MAX)
        self.value = MOLE_TYPES[person_type]["value"]
        self.lifetime = 0
        self.max_lifetime = 150

    def appear(self):
        if self.state == MoleState.HIDDEN:
            self.state = MoleState.APPEARING
            self.scale = 0.0
            self.lifetime = 0

    def update(self):
        self.lifetime += 1

        if self.lifetime > self.max_lifetime:
            self.scale = 0.0
            self.state = MoleState.HIDDEN
            return

        if self.state == MoleState.APPEARING:
            self.scale += MOLE_SCALE_SPEED
            if self.scale >= 1.0:
                self.scale = 1.0
                self.state = MoleState.VISIBLE
                self.visible_timer = 0

        elif self.state == MoleState.VISIBLE:
            self.visible_timer += 1
            if self.visible_timer >= self.visible_duration:
                self.state = MoleState.DISAPPEARING

        elif self.state == MoleState.DISAPPEARING:
            self.scale -= MOLE_SCALE_SPEED
            if self.scale <= 0.01:
                self.scale = 0.0
                self.state = MoleState.HIDDEN

        elif self.state == MoleState.HIT:
            self.scale -= MOLE_SCALE_SPEED * 2
            if self.scale <= 0.01:
                self.scale = 0.0
                self.state = MoleState.HIDDEN

    def hit(self):
        if self.state in (MoleState.APPEARING, MoleState.VISIBLE):
            self.state = MoleState.HIT
            return True
        return False

    def is_hittable(self):
        return self.state in (MoleState.APPEARING, MoleState.VISIBLE)

    def is_finished(self):
        return self.state == MoleState.HIDDEN

    def is_dangerous(self):
        return self.value < 0

    def get_money(self):
        return self.value if self.value > 0 else 0

    def draw(self, x, y):
        if self.state == MoleState.HIDDEN or self.scale <= 0:
            return

        img_idx = self.game.person_img_indices.get(self.person_type)
        if img_idx is not None:
            img_bank, u, v, w, h = img_idx
            scaled_w = int(w * self.scale)
            scaled_h = int(h * self.scale)

            if scaled_w > 0 and scaled_h > 0:
                draw_x = x - scaled_w // 2

                if self.state in (MoleState.APPEARING, MoleState.VISIBLE):
                    fixed_bottom_y = y - CHARACTER_DRAW_OFFSET_Y + h
                    draw_y = fixed_bottom_y - scaled_h
                else:
                    fixed_top_y = y - CHARACTER_DRAW_OFFSET_Y
                    draw_y = fixed_top_y

                self._draw_scaled(img_bank, u, v, w, h, draw_x, draw_y, scaled_w, scaled_h)

                if self.is_dangerous() and self.scale >= 0.8 and (pyxel.frame_count // 8) % 2 == 0:
                    pyxel.text(x - 4, draw_y - 10, "!!", self.game.COL_RED)

    def _draw_scaled(self, img_bank, src_x, src_y, src_w, src_h, dst_x, dst_y, dst_w, dst_h):
        img = pyxel.images[img_bank]
        transparent = self.game.transparent_color
        for dy in range(dst_h):
            sy = src_y + int(dy * src_h / dst_h)
            for dx in range(dst_w):
                sx = src_x + int(dx * src_w / dst_w)
                col = img.pget(sx, sy)
                if col != transparent:
                    pyxel.pset(dst_x + dx, dst_y + dy, col)


# =============================================================================
# Hole クラス
# =============================================================================
class Hole:
    def __init__(self, x, y, key, key_name, greek_name, game):
        self.x = x
        self.y = y
        self.key = key
        self.key_name = key_name
        self.greek_name = greek_name
        self.game = game
        self.current_mole = None

    def spawn_mole(self, person_type):
        if self.current_mole and self.current_mole.is_finished():
            self.current_mole = None
        if self.current_mole and self.current_mole.scale <= 0:
            self.current_mole = None
        if self.current_mole is None:
            self.current_mole = Mole(person_type, self.game)
            self.current_mole.appear()
            return True
        return False

    def try_hit(self):
        if self.current_mole and self.current_mole.is_hittable():
            return self.current_mole.hit()
        return False

    def update(self):
        if self.current_mole:
            self.current_mole.update()
            if (self.current_mole.is_finished() or
                self.current_mole.lifetime > self.current_mole.max_lifetime or
                self.current_mole.scale <= 0):
                self.current_mole = None

    def draw(self):
        if self.current_mole and not self.current_mole.is_finished() and self.current_mole.scale > 0:
            self.current_mole.draw(self.x, self.y)

        if self.game.jp_font:
            pyxel.text(self.x - 4, self.y - 55, self.greek_name, self.game.COL_WHITE, self.game.jp_font)

        key_text = f"[{self.key_name}]"
        text_x = self.x - len(key_text) * 2
        text_y = self.y + 40
        pyxel.rect(text_x - 2, text_y - 1, len(key_text) * 4 + 4, 8, self.game.COL_GRAY)
        pyxel.rectb(text_x - 2, text_y - 1, len(key_text) * 4 + 4, 8, self.game.COL_BLACK)
        pyxel.text(text_x, text_y, key_text, self.game.COL_WHITE)


# =============================================================================
# FallingBill クラス
# =============================================================================
class FallingBill:
    def __init__(self, x, game):
        self.x = x
        self.y = -20
        self.speed = random.uniform(2, 5)
        self.rotation = random.uniform(0, 360)
        self.rot_speed = random.uniform(-5, 5)
        self.game = game

    def update(self):
        self.y += self.speed
        self.rotation += self.rot_speed

    def is_off_screen(self):
        return self.y > SCREEN_HEIGHT + 20

    def draw(self):
        img_bank, u, v, w, h = self.game.bill_img
        draw_x = int(self.x) - w // 2
        draw_y = int(self.y) - h // 2
        pyxel.blt(draw_x, draw_y, img_bank, u, v, w, h, self.game.transparent_color)


# =============================================================================
# Game クラス
# =============================================================================
class Game:
    def __init__(self):
        pyxel.init(SCREEN_WIDTH, SCREEN_HEIGHT, title="KEIO MOGURA", fps=FPS, display_scale=DISPLAY_SCALE)
        pyxel.mouse(True)

        # 日本語フォント読み込み
        font_path = ASSETS_DIR / "misaki_gothic.bdf"
        if font_path.exists():
            self.jp_font = pyxel.Font(str(font_path))
        else:
            self.jp_font = None

        # 画像読み込み
        self.person_img_indices = {}
        self.bg_loaded = False
        self.transparent_color = 0
        self.color_to_index = {}
        self._load_images()

        self.sounds = {}
        self._setup_sounds()
        self._setup_pyxel_sounds()

        # ゲーム状態
        self.reset_game()

        # BGM再生開始
        self._start_bgm()

        # Pyxelメインループ開始
        pyxel.run(self.update, self.draw)

    def _setup_sounds(self):
        pygame.mixer.init(frequency=44100, size=-16, channels=2, buffer=512)
        pygame.mixer.set_num_channels(8)

        # 効果音を読み込む
        sound_files = {
            "hit": SOUND_FILE_HIT,
            "gameover": SOUND_FILE_GAMEOVER,
            "clear": SOUND_FILE_CLEAR,
            "start": SOUND_FILE_START,
            "money_fall": SOUND_FILE_MONEY_FALL,
        }

        for name, path in sound_files.items():
            try:
                if path.exists():
                    self.sounds[name] = pygame.mixer.Sound(str(path))
                    print(f"サウンド読み込み成功: {name}")
                else:
                    print(f"サウンドファイルなし: {name}")
                    self.sounds[name] = None
            except Exception as e:
                print(f"サウンド読み込みエラー ({name}): {e}")
                self.sounds[name] = None

    def _start_bgm(self):
        """BGMを開始"""
        try:
            if SOUND_FILE_BGM.exists():
                pygame.mixer.music.load(str(SOUND_FILE_BGM))
                pygame.mixer.music.set_volume(0.5)
                pygame.mixer.music.play(-1)  # ループ再生
                print("BGM再生開始")
        except Exception as e:
            print(f"BGM読み込みエラー: {e}")

    def play_sound(self, name):
        """効果音を再生"""
        if name in self.sounds and self.sounds[name]:
            self.sounds[name].play()

    def _setup_pyxel_sounds(self):
        """テキストビープ音を設定"""
        pyxel.sounds[0].set(
            notes="C4",
            tones="S",
            volumes="7",
            effects="N",
            speed=3
        )

    def play_beep(self):
        """Pyxelのビープ音を再生"""
        pyxel.play(0, 0)

    def _load_images(self):
        """すべての画像から255色パレットを構築して読み込む"""
        try:
            image_paths = [
                ASSETS_DIR / "background.png",
                ASSETS_DIR / "kitasato.png",
                ASSETS_DIR / "tsuda.png",
                ASSETS_DIR / "shibusawa.png",
                ASSETS_DIR / "fukuzawa.png",
                ASSETS_DIR / "fukuzawa_statue.png",
            ]

            colors = build_palette_from_images(image_paths)
            self.color_to_index = setup_pyxel_palette(colors)

            # マゼンタ（透明色）のインデックスを取得
            if (255, 0, 255) in self.color_to_index:
                self.transparent_color = self.color_to_index[(255, 0, 255)]
            else:
                self.transparent_color = find_closest_color(255, 0, 255, self.color_to_index)

            # UI色インデックス
            self.COL_BLACK = self.color_to_index.get((0, 0, 0), 0)
            self.COL_WHITE = self.color_to_index.get((255, 255, 255), 1)
            self.COL_RED = self.color_to_index.get((255, 0, 0), 2)
            self.COL_YELLOW = self.color_to_index.get((255, 255, 0), 3)
            self.COL_DARK_BLUE = self.color_to_index.get((0, 0, 139), 4)
            self.COL_SKY_BLUE = self.color_to_index.get((135, 206, 235), 5)
            self.COL_GRASS_GREEN = self.color_to_index.get((100, 200, 100), 6)
            self.COL_GRAY = self.color_to_index.get((128, 128, 128), 7)
            self.COL_LIGHT_GREEN = self.color_to_index.get((144, 238, 144), 8)

            # 背景画像（イメージバンク0）
            bg_path = ASSETS_DIR / "background.png"
            if bg_path.exists():
                load_image_with_palette(0, 0, 0, str(bg_path), self.color_to_index, self.transparent_color)
                self.bg_loaded = True

            # 人物画像をイメージバンク1に読み込む
            y_offset = 0
            for person_type in ["kitasato", "tsuda", "shibusawa", "fukuzawa"]:
                img_path = ASSETS_DIR / f"{person_type}.png"
                if img_path.exists():
                    w, h = PERSON_IMG_SIZES[person_type]
                    load_image_with_palette(1, 0, y_offset, str(img_path), self.color_to_index, self.transparent_color)
                    self.person_img_indices[person_type] = (1, 0, y_offset, w, h)
                    y_offset += h

            # 福沢像（イメージバンク2）
            statue_path = ASSETS_DIR / "fukuzawa_statue.png"
            if statue_path.exists():
                load_image_with_palette(2, 0, 0, str(statue_path), self.color_to_index, self.transparent_color)
                self.statue_loaded = True
                self.statue_w, self.statue_h = 79, 100
            else:
                self.statue_loaded = False
                self.statue_w, self.statue_h = 0, 0

            # お札をイメージバンク2に描画（座標80,0から）
            self._draw_bill_sprite(2, 80, 0)
            self.bill_img = (2, 80, 0, BILL_WIDTH, BILL_HEIGHT)

        except Exception as e:
            print(f"画像読み込みエラー: {e}")
            import traceback
            traceback.print_exc()

    def _draw_bill_sprite(self, img_bank, x, y):
        """お札のドット絵をイメージバンクに描画"""
        img = pyxel.images[img_bank]

        # 背景（薄緑）
        for py in range(BILL_HEIGHT):
            for px in range(BILL_WIDTH):
                img.pset(x + px, y + py, self.COL_LIGHT_GREEN)

        # 外枠（黒）
        for px in range(BILL_WIDTH):
            img.pset(x + px, y, self.COL_BLACK)
            img.pset(x + px, y + BILL_HEIGHT - 1, self.COL_BLACK)
        for py in range(BILL_HEIGHT):
            img.pset(x, y + py, self.COL_BLACK)
            img.pset(x + BILL_WIDTH - 1, y + py, self.COL_BLACK)

        # 内側の枠（濃い緑→黒で代用）
        for px in range(BILL_WIDTH - 4):
            img.pset(x + 2 + px, y + 2, self.COL_GRASS_GREEN)
            img.pset(x + 2 + px, y + BILL_HEIGHT - 3, self.COL_GRASS_GREEN)
        for py in range(BILL_HEIGHT - 4):
            img.pset(x + 2, y + 2 + py, self.COL_GRASS_GREEN)
            img.pset(x + BILL_WIDTH - 3, y + 2 + py, self.COL_GRASS_GREEN)

        # 中央に「万」風のパターン
        cx = x + BILL_WIDTH // 2
        cy = y + BILL_HEIGHT // 2

        # 横線3本
        for i in range(-3, 4):
            img.pset(cx + i, cy - 2, self.COL_BLACK)
            img.pset(cx + i, cy + 2, self.COL_BLACK)
        for i in range(-2, 3):
            img.pset(cx + i, cy, self.COL_BLACK)

        # 縦線
        for i in range(-2, 3):
            img.pset(cx, cy + i, self.COL_BLACK)

        # 四隅に黄色の装飾
        img.pset(x + 1, y + 1, self.COL_YELLOW)
        img.pset(x + BILL_WIDTH - 2, y + 1, self.COL_YELLOW)
        img.pset(x + 1, y + BILL_HEIGHT - 2, self.COL_YELLOW)
        img.pset(x + BILL_WIDTH - 2, y + BILL_HEIGHT - 2, self.COL_YELLOW)

    def reset_game(self):
        """ゲームをリセット"""
        self.state = GameState.TITLE
        self.total_money = 0
        self.time_limit = 60
        self.remaining_time = self.time_limit
        self.frame_count = 0

        # 穴を作成
        self.holes = []
        for i, (x, y) in enumerate(HOLE_POSITIONS):
            self.holes.append(Hole(x, y, HOLE_KEYS[i], HOLE_KEY_NAMES[i], HOLE_GREEK[i], self))

        self.hit_effects = []
        self.spawn_timer = 0
        self.spawn_interval = random.randint(SPAWN_INTERVAL_MIN, SPAWN_INTERVAL_MAX)

        # ゲームオーバー演出
        self.gameover_page_index = 0
        self.gameover_display_money = 0
        self.money_falling = False
        self.falling_bills = []
        self.money_fall_initial = 0

        # テキスト表示演出用
        self.gameover_char_index = 0
        self.gameover_char_timer = 0
        self.gameover_text_speed = 2

    def update(self):
        """更新処理"""
        # Qキーで終了
        if pyxel.btnp(pyxel.KEY_Q):
            pyxel.quit()

        self.frame_count += 1

        if self.state == GameState.TITLE:
            self._update_title()
        elif self.state == GameState.RULE:
            self._update_rule()
        elif self.state == GameState.PLAYING:
            self._update_playing()
        elif self.state == GameState.GAMEOVER:
            self._update_gameover()
        elif self.state == GameState.CLEAR:
            self._update_clear()

    def _update_title(self):
        # キー入力
        if pyxel.btnp(pyxel.KEY_SPACE):
            self.play_sound("start")
            self.reset_game()
            self.state = GameState.PLAYING
        elif pyxel.btnp(pyxel.KEY_R):
            self.state = GameState.RULE

        # マウスクリック
        if pyxel.btnp(pyxel.MOUSE_BUTTON_LEFT):
            mx, my = pyxel.mouse_x, pyxel.mouse_y
            start_text = "[SPACE] ゲームスタート"
            start_w = self._get_text_width(start_text)
            start_x = SCREEN_WIDTH // 2 - start_w // 2
            if start_x - 4 <= mx <= start_x + start_w + 4 and 218 <= my <= 230:
                self.play_sound("start")
                self.reset_game()
                self.state = GameState.PLAYING
            rule_text = "[R] ルール説明"
            rule_w = self._get_text_width(rule_text)
            rule_x = SCREEN_WIDTH // 2 - rule_w // 2
            if rule_x - 4 <= mx <= rule_x + rule_w + 4 and 234 <= my <= 246:
                self.state = GameState.RULE

    def _update_rule(self):
        if pyxel.btnp(pyxel.KEY_SPACE):
            self.state = GameState.TITLE
        if pyxel.btnp(pyxel.MOUSE_BUTTON_LEFT):
            mx, my = pyxel.mouse_x, pyxel.mouse_y
            back = "[SPACE] タイトルへ"
            back_w = self._get_text_width(back)
            back_x = SCREEN_WIDTH // 2 - back_w // 2
            if back_x - 4 <= mx <= back_x + back_w + 4 and 236 <= my <= 252:
                self.state = GameState.TITLE

    def _update_playing(self):
        # タイマー更新
        if self.frame_count % FPS == 0:
            self.remaining_time -= 1
            if self.remaining_time <= 0:
                self.play_sound("clear")
                self.state = GameState.CLEAR

        # モグラスポーン
        self.spawn_timer += 1
        if self.spawn_timer >= self.spawn_interval:
            self._spawn_mole()
            self.spawn_timer = 0
            self.spawn_interval = random.randint(SPAWN_INTERVAL_MIN, SPAWN_INTERVAL_MAX)

        # 穴更新
        for hole in self.holes:
            hole.update()

        # エフェクト更新
        for effect in self.hit_effects[:]:
            effect.update()
            if effect.is_finished():
                self.hit_effects.remove(effect)

        # キー入力処理
        for hole in self.holes:
            if pyxel.btnp(hole.key):
                self._hit_hole(hole)

        # マウスクリック処理
        if pyxel.btnp(pyxel.MOUSE_BUTTON_LEFT):
            mx, my = pyxel.mouse_x, pyxel.mouse_y
            for hole in self.holes:
                if hole.current_mole and hole.current_mole.is_hittable():
                    mole = hole.current_mole
                    img_idx = self.person_img_indices.get(mole.person_type)
                    if img_idx:
                        _, _, _, w, h = img_idx
                        scaled_w = int(w * mole.scale)
                        scaled_h = int(h * mole.scale)
                        draw_x = hole.x - scaled_w // 2
                        draw_y = hole.y - CHARACTER_DRAW_OFFSET_Y + h - scaled_h
                        if draw_x <= mx <= draw_x + scaled_w and draw_y <= my <= draw_y + scaled_h:
                            self._hit_hole(hole)
                            break

    def _hit_hole(self, hole):
        """穴のモグラを叩く処理"""
        if hole.current_mole and hole.current_mole.is_hittable():
            mole = hole.current_mole
            if mole.is_dangerous():
                self.play_sound("gameover")
                pygame.mixer.music.stop()
                self.gameover_display_money = self.total_money
                self.state = GameState.GAMEOVER
                self.gameover_page_index = 0
                self.gameover_char_index = 0
            else:
                self.play_sound("hit")
                money = mole.get_money()
                self.total_money += money
                self.hit_effects.append(HitEffect(hole.x, hole.y - 30, self.COL_YELLOW))
            hole.try_hit()

    def _update_gameover(self):
        # テキスト表示演出
        if self.gameover_page_index < len(GAMEOVER_PAGES):
            current_page = GAMEOVER_PAGES[self.gameover_page_index]
            total_chars = sum(len(line) for line in current_page)

            if self.gameover_char_index < total_chars:
                self.gameover_char_timer += 1
                if self.gameover_char_timer >= self.gameover_text_speed:
                    self.gameover_char_timer = 0
                    self.gameover_char_index += 1
                    self.play_beep()  # テキストビープ音（Pyxel内蔵音）

        # お金演出
        if self.money_falling:
            if self.gameover_display_money > 0:
                if self.money_fall_initial == 0:
                    self.money_fall_initial = self.gameover_display_money
                decrease = max(1, self.money_fall_initial // 84)
                self.gameover_display_money = max(0, self.gameover_display_money - decrease)

                if self.frame_count % 2 == 0:
                    self.falling_bills.append(FallingBill(random.randint(20, SCREEN_WIDTH - 20), self))

            for bill in self.falling_bills[:]:
                bill.update()
                if bill.is_off_screen():
                    self.falling_bills.remove(bill)

        # キー・マウス入力処理
        if pyxel.btnp(pyxel.KEY_SPACE) or pyxel.btnp(pyxel.MOUSE_BUTTON_LEFT):
            if self.gameover_page_index < len(GAMEOVER_PAGES):
                current_page = GAMEOVER_PAGES[self.gameover_page_index]
                total_chars = sum(len(line) for line in current_page)

                if self.gameover_char_index < total_chars:
                    self.gameover_char_index = total_chars
                else:
                    self.play_sound("start")
                    if self.gameover_page_index < len(GAMEOVER_PAGES) - 1:
                        self.gameover_page_index += 1
                        self.gameover_char_index = 0
                        if self.gameover_page_index >= MONEY_FALL_START_PAGE:
                            self.money_falling = True
                            self.play_sound("money_fall")
                    else:
                        self._start_bgm()
                        self.reset_game()
            else:
                self.reset_game()

    def _update_clear(self):
        if pyxel.btnp(pyxel.KEY_SPACE) or pyxel.btnp(pyxel.MOUSE_BUTTON_LEFT):
            self.reset_game()

    def _spawn_mole(self):
        """モグラをスポーン"""
        active = sum(1 for h in self.holes if h.current_mole and not h.current_mole.is_finished())
        if active >= MAX_ACTIVE_MOLES:
            return

        available = [h for h in self.holes if h.current_mole is None or h.current_mole.is_finished()]
        if not available:
            return

        hole = random.choice(available)

        if random.random() < FUKUZAWA_SPAWN_RATE:
            person_type = "fukuzawa"
        else:
            person_type = random.choice(["kitasato", "tsuda", "shibusawa"])

        hole.spawn_mole(person_type)

    def draw(self):
        """描画処理"""
        if self.state == GameState.TITLE:
            self._draw_title()
        elif self.state == GameState.RULE:
            self._draw_rule()
        elif self.state == GameState.PLAYING:
            self._draw_playing()
        elif self.state == GameState.GAMEOVER:
            self._draw_gameover()
        elif self.state == GameState.CLEAR:
            self._draw_clear()

    def _draw_text_jp(self, x, y, text, col):
        """日本語テキストを描画"""
        if self.jp_font:
            pyxel.text(x, y, text, col, self.jp_font)
        else:
            pyxel.text(x, y, text, col)

    def _get_text_width(self, text):
        """テキストのピクセル幅を計算（半角4px、全角8px）"""
        width = 0
        for char in text:
            if ord(char) < 128:
                # ASCII文字は半角（4ピクセル）
                width += 4
            else:
                # 日本語・全角文字は全角（8ピクセル）
                width += 8
        return width

    def _draw_title(self):
        """タイトル画面"""
        # 背景
        if self.bg_loaded:
            pyxel.blt(0, 0, 0, 0, 0, SCREEN_WIDTH, SCREEN_HEIGHT)
        else:
            pyxel.cls(self.COL_SKY_BLUE)

        # キャラ表示
        person_types = ["kitasato", "tsuda", "shibusawa", "fukuzawa"]
        for i, (x, y) in enumerate(HOLE_POSITIONS):
            person_type = person_types[i]
            img_idx = self.person_img_indices.get(person_type)
            if img_idx:
                img_bank, u, v, w, h = img_idx
                draw_x = x - w // 2
                draw_y = y - CHARACTER_DRAW_OFFSET_Y
                pyxel.blt(draw_x, draw_y, img_bank, u, v, w, h, self.transparent_color)

            # ギリシャ文字を建物の上に表示
            if self.jp_font:
                self._draw_text_jp(x - 4, y - 55, HOLE_GREEK[i], self.COL_WHITE)

        # タイトルテキスト背景
        title_text = "KEIO MOGURA"
        title_w = len(title_text) * 4 + 20
        title_x = SCREEN_WIDTH // 2 - title_w // 2
        pyxel.rect(title_x, 25, title_w, 20, self.COL_DARK_BLUE)
        pyxel.rectb(title_x, 25, title_w, 20, self.COL_BLACK)
        pyxel.text(SCREEN_WIDTH // 2 - len(title_text) * 2, 32, title_text, self.COL_YELLOW)

        # 操作説明（黒背景付き）
        start_text = "[SPACE] ゲームスタート"
        rule_text = "[R] ルール説明"

        # SPACE テキストの背景
        start_w = self._get_text_width(start_text)
        start_x = SCREEN_WIDTH // 2 - start_w // 2
        pyxel.rect(start_x - 4, 218, start_w + 8, 12, self.COL_BLACK)
        self._draw_text_jp(start_x, 220, start_text, self.COL_WHITE)

        # R テキストの背景
        rule_w = self._get_text_width(rule_text)
        rule_x = SCREEN_WIDTH // 2 - rule_w // 2
        pyxel.rect(rule_x - 4, 234, rule_w + 8, 12, self.COL_BLACK)
        self._draw_text_jp(rule_x, 236, rule_text, self.COL_WHITE)

        # クレジット
        credit = "2025 SFC"
        pyxel.text(SCREEN_WIDTH // 2 - self._get_text_width(credit) // 2, 248, credit, self.COL_GRAY)

    def _draw_rule(self):
        """ルール画面"""
        pyxel.cls(self.COL_DARK_BLUE)

        # タイトル
        title = "ルール説明"
        self._draw_text_jp(SCREEN_WIDTH // 2 - self._get_text_width(title) // 2, 8, title, self.COL_YELLOW)

        # 操作説明
        control = "K・E・I・Oキーで人物を叩く"
        self._draw_text_jp(SCREEN_WIDTH // 2 - self._get_text_width(control) // 2, 32, control, self.COL_WHITE)

        char_info = [
            ("kitasato", "北里", "+1,000", (40, 50)),
            ("tsuda", "津田", "+5,000", (96, 50)),
            ("shibusawa", "渋沢", "+10,000", (152, 50)),
            ("fukuzawa", "福沢", "NG!", (208, 50)),
        ]

        for person_type, name, value, (x, y) in char_info:
            img_idx = self.person_img_indices.get(person_type)
            if img_idx:
                img_bank, u, v, w, h = img_idx
                draw_x = x - w // 2
                draw_y = y
                pyxel.blt(draw_x, draw_y, img_bank, u, v, w, h, self.transparent_color)

            # 名前と金額の色（福沢は赤）
            if person_type == "fukuzawa":
                name_color = self.COL_RED
                value_color = self.COL_RED
            else:
                name_color = self.COL_WHITE
                value_color = self.COL_YELLOW

            self._draw_text_jp(x - self._get_text_width(name) // 2, y + 65, name, name_color)
            self._draw_text_jp(x - self._get_text_width(value) // 2, y + 80, value, value_color)

        # 警告メッセージ
        warn1 = "福沢諭吉を叩くと"
        warn2 = "稼いだお金は全て没収！"
        self._draw_text_jp(SCREEN_WIDTH // 2 - self._get_text_width(warn1) // 2, 175, warn1, self.COL_WHITE)
        self._draw_text_jp(SCREEN_WIDTH // 2 - self._get_text_width(warn2) // 2, 193, warn2, self.COL_RED)

        # 戻るボタン
        back = "[SPACE] タイトルへ"
        self._draw_text_jp(SCREEN_WIDTH // 2 - self._get_text_width(back) // 2, 240, back, self.COL_WHITE)

    def _draw_playing(self):
        """ゲーム画面"""
        # 背景
        if self.bg_loaded:
            pyxel.blt(0, 0, 0, 0, 0, SCREEN_WIDTH, SCREEN_HEIGHT)
        else:
            pyxel.cls(self.COL_SKY_BLUE)

        # 穴を描画
        for hole in self.holes:
            hole.draw()

        # エフェクト
        for effect in self.hit_effects:
            effect.draw()

        # UI
        self._draw_ui()

    def _draw_ui(self):
        """UI描画"""
        # 上部バー
        pyxel.rect(0, 0, SCREEN_WIDTH, 18, self.COL_DARK_BLUE)
        pyxel.line(0, 18, SCREEN_WIDTH, 18, self.COL_BLACK)

        # 獲得金額
        money_text = f"¥{self.total_money:,}"
        self._draw_text_jp(5, 3, money_text, self.COL_YELLOW)

        # 残り時間
        time_color = self.COL_RED if self.remaining_time <= 10 else self.COL_WHITE
        time_text = f"{self.remaining_time}秒"
        self._draw_text_jp(SCREEN_WIDTH - 30, 3, time_text, time_color)

    def _draw_gameover(self):
        """ゲームオーバー画面"""
        # 上半分：背景画像
        if self.bg_loaded:
            pyxel.blt(0, 0, 0, 0, 0, SCREEN_WIDTH, SCREEN_HEIGHT)
        else:
            pyxel.cls(self.COL_SKY_BLUE)
            pyxel.rect(0, 45, SCREEN_WIDTH, 83, self.COL_GRASS_GREEN)

        # 福沢像
        if self.statue_loaded:
            pyxel.blt(70 - self.statue_w // 2, 30, 2, 0, 0, self.statue_w, self.statue_h, self.transparent_color)

        # 落下するお札
        for bill in self.falling_bills:
            bill.draw()

        # UI（上部バー）
        pyxel.rect(0, 0, SCREEN_WIDTH, 18, self.COL_DARK_BLUE)
        pyxel.line(0, 18, SCREEN_WIDTH, 18, self.COL_BLACK)

        # 金額表示
        money_text = f"¥{self.gameover_display_money:,}"
        self._draw_text_jp(5, 3, money_text, self.COL_YELLOW)

        # 下半分：メッセージ（黒背景）
        pyxel.rect(0, 128, SCREEN_WIDTH, 128, self.COL_BLACK)
        pyxel.line(0, 128, SCREEN_WIDTH, 128, self.COL_GRAY)

        # 現在のページ（1文字ずつ表示）
        if self.gameover_page_index < len(GAMEOVER_PAGES):
            y = 145
            chars_shown = 0
            for line in GAMEOVER_PAGES[self.gameover_page_index]:
                line_start = chars_shown
                line_end = chars_shown + len(line)

                if self.gameover_char_index >= line_end:
                    display_text = line
                elif self.gameover_char_index > line_start:
                    display_text = line[:self.gameover_char_index - line_start]
                else:
                    display_text = ""

                if display_text:
                    line_width = self._get_text_width(line)
                    text_x = SCREEN_WIDTH // 2 - line_width // 2
                    self._draw_text_jp(text_x, y, display_text, self.COL_WHITE)

                chars_shown = line_end
                y += 16

        # 操作ヒント
        if self.gameover_page_index < len(GAMEOVER_PAGES) - 1:
            hint = "SPACE"
            pyxel.text(SCREEN_WIDTH // 2 - self._get_text_width(hint) // 2, 235, hint, self.COL_GRAY)
        else:
            hint = "[SPACE] タイトルへ"
            self._draw_text_jp(SCREEN_WIDTH // 2 - self._get_text_width(hint) // 2, 235, hint, self.COL_WHITE)

    def _draw_clear(self):
        """クリア画面"""
        pyxel.cls(self.COL_DARK_BLUE)

        # クリアテキスト
        timeup = "TIME UP!"
        pyxel.text(SCREEN_WIDTH // 2 - self._get_text_width(timeup) // 2, 50, timeup, self.COL_YELLOW)

        result = "結果発表"
        self._draw_text_jp(SCREEN_WIDTH // 2 - self._get_text_width(result) // 2, 90, result, self.COL_WHITE)

        money_label = f"獲得金額: ¥{self.total_money:,}"
        self._draw_text_jp(SCREEN_WIDTH // 2 - self._get_text_width(money_label) // 2, 130, money_label, self.COL_YELLOW)

        # 評価
        if self.total_money >= 50000:
            rank = "素晴らしい！"
        elif self.total_money >= 30000:
            rank = "なかなか！"
        elif self.total_money >= 10000:
            rank = "まあまあ"
        else:
            rank = "もっと頑張ろう"

        self._draw_text_jp(SCREEN_WIDTH // 2 - self._get_text_width(rank) // 2, 170, rank, self.COL_WHITE)

        back = "[SPACE] タイトルへ"
        self._draw_text_jp(SCREEN_WIDTH // 2 - self._get_text_width(back) // 2, 230, back, self.COL_WHITE)


# =============================================================================
# メイン
# =============================================================================
if __name__ == "__main__":
    Game()
