"""ゲームオーバー画面のスクリーンショットを撮影するスクリプト（PIL版）"""
import random
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

# 定数
SCREEN_WIDTH = 256
SCREEN_HEIGHT = 256
BILL_WIDTH = 20
BILL_HEIGHT = 12

ASSETS_DIR = Path(__file__).parent / "assets"
SCREENSHOTS_DIR = Path(__file__).parent.parent / "screenshots"


def create_bill_image():
    """お札画像を作成"""
    bill = Image.new("RGBA", (BILL_WIDTH, BILL_HEIGHT), (144, 238, 144, 255))
    draw = ImageDraw.Draw(bill)

    # 外枠（黒）
    draw.rectangle([0, 0, BILL_WIDTH-1, BILL_HEIGHT-1], outline=(0, 0, 0, 255))

    # 内側の枠（草緑）
    draw.rectangle([2, 2, BILL_WIDTH-3, BILL_HEIGHT-3], outline=(100, 200, 100, 255))

    # 中央のパターン
    cx, cy = BILL_WIDTH // 2, BILL_HEIGHT // 2
    for i in range(-3, 4):
        bill.putpixel((cx + i, cy - 2), (0, 0, 0, 255))
        bill.putpixel((cx + i, cy + 2), (0, 0, 0, 255))
    for i in range(-2, 3):
        bill.putpixel((cx + i, cy), (0, 0, 0, 255))
        bill.putpixel((cx, cy + i), (0, 0, 0, 255))

    # 四隅に黄色
    bill.putpixel((1, 1), (255, 255, 0, 255))
    bill.putpixel((BILL_WIDTH-2, 1), (255, 255, 0, 255))
    bill.putpixel((1, BILL_HEIGHT-2), (255, 255, 0, 255))
    bill.putpixel((BILL_WIDTH-2, BILL_HEIGHT-2), (255, 255, 0, 255))

    return bill


def create_gameover_screenshot():
    """ゲームオーバー画面のスクリーンショットを作成"""
    # 背景画像を読み込む
    bg_path = ASSETS_DIR / "background.png"
    if bg_path.exists():
        img = Image.open(bg_path).convert("RGBA")
        img = img.resize((SCREEN_WIDTH, SCREEN_HEIGHT), Image.Resampling.NEAREST)
    else:
        # フォールバック背景
        img = Image.new("RGBA", (SCREEN_WIDTH, SCREEN_HEIGHT), (135, 206, 235, 255))
        draw = ImageDraw.Draw(img)
        draw.rectangle([0, 180, SCREEN_WIDTH, SCREEN_HEIGHT], fill=(100, 200, 100, 255))

    # 福沢像を読み込んで配置（main.pyと同じ位置: x=70-w//2, y=30）
    statue_path = ASSETS_DIR / "fukuzawa_statue.png"
    if statue_path.exists():
        statue = Image.open(statue_path).convert("RGBA")
        statue_x = 70 - statue.width // 2
        img.paste(statue, (statue_x, 30), statue)

    # 落下するお札を配置
    bill = create_bill_image()
    for _ in range(15):
        x = random.randint(20, SCREEN_WIDTH - 20)
        y = random.randint(30, 120)
        draw_x = x - BILL_WIDTH // 2
        draw_y = y - BILL_HEIGHT // 2
        img.paste(bill, (draw_x, draw_y), bill)

    # 下半分を黒で塗りつぶし
    draw = ImageDraw.Draw(img)
    draw.rectangle([0, 128, SCREEN_WIDTH, SCREEN_HEIGHT], fill=(0, 0, 0, 255))

    # 上部バー
    draw.rectangle([0, 0, SCREEN_WIDTH, 18], fill=(0, 0, 139, 255))
    draw.line([0, 18, SCREEN_WIDTH, 18], fill=(0, 0, 0, 255))

    # 日本語フォントを読み込む
    font = None
    font_small = None
    font_paths = [
        "/System/Library/Fonts/ヒラギノ角ゴシック W3.ttc",
        "/System/Library/Fonts/Hiragino Sans GB.ttc",
        "/Library/Fonts/Arial Unicode.ttf",
    ]
    for fp in font_paths:
        if Path(fp).exists():
            try:
                font = ImageFont.truetype(fp, 12)
                font_small = ImageFont.truetype(fp, 10)
                break
            except:
                continue

    if font is None:
        font = ImageFont.load_default()
        font_small = font

    # 金額表示
    money_text = "¥9,435"
    draw.text((5, 4), money_text, fill=(255, 255, 0, 255), font=font)

    # テキスト
    texts = [
        "...というわけで",
        "稼いだお金は全て没収です",
    ]
    y_start = 145
    for i, text in enumerate(texts):
        bbox = draw.textbbox((0, 0), text, font=font)
        text_width = bbox[2] - bbox[0]
        x = SCREEN_WIDTH // 2 - text_width // 2
        draw.text((x, y_start + i * 18), text, fill=(255, 255, 255, 255), font=font)

    # 操作説明
    hint = "[SPACE] タイトルへ"
    bbox = draw.textbbox((0, 0), hint, font=font_small)
    hint_width = bbox[2] - bbox[0]
    draw.text((SCREEN_WIDTH // 2 - hint_width // 2, 230), hint, fill=(255, 255, 255, 255), font=font_small)

    # RGB形式に変換して保存
    img_rgb = img.convert("RGB")

    SCREENSHOTS_DIR.mkdir(parents=True, exist_ok=True)
    output_path = SCREENSHOTS_DIR / "gameover.png"
    img_rgb.save(str(output_path))
    print(f"Screenshot saved: {output_path}")


if __name__ == "__main__":
    create_gameover_screenshot()
