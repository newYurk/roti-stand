# Картинки Сом и пса — Draw Things (сборка 119)

Сделаны 02.12.2026 локально в Draw Things (HTTP API, порт 7860), модель **Krea 2 turbo** (`krea_2_turbo_q8p.ckpt`),
8 шагов, сэмплер Euler A Trailing, guidance 1,5, без LoRA. Решение Claude ⚑ (по её слову), см. `docs/decisions-log.md`.

## Как повторить

1. **Лист 1024×576, txt2img.** Стиль у обоих один:
   `drawn with wax crayons on brown kraft paper, visible crayon strokes and paper grain, naive children's-book illustration, warm limited palette, flat shapes, soft hatched shadows, no text, no letters`
   - Сом — seed **5**: `character sheet of one friendly middle-aged Thai street-food customer auntie, hair in a bun, gold hoop earrings, red blouse with white dots, shown waist-up four times side by side: waiting with folded hands, knocking impatiently with a fist and frowning, nodding with a small smile, overjoyed laughing holding a crispy roti, plain light background, ` + стиль.
   - Пёс — seed **9**: `a sleepy brown street dog, three poses side by side: sleeping curled up, sitting up wagging hopeful, happily eating a roti, plain light background, ` + стиль.
2. **Увеличение ×2, img2img 2048×1152**, `denoising_strength` **0,35**, тот же seed (Сом 5, пёс 9). Промпт:
   Сом — `four poses of the same friendly Thai auntie in a red polka-dot blouse, hair bun, gold hoop earrings`; пёс —
   `a brown street dog in three poses: sleeping, sitting, eating a roti`; стиль — как выше, без «soft hatched shadows» и «no letters».
3. **Вырезка.** Фон — медианный цвет края картинки; всё, что ближе 38 по RGB и связано с краем, — фон; открытие 2 px,
   заливка дыр, 4 крупнейшие (Сом) / 3 (пёс) фигуры слева направо, край альфы размыт на 1 px.
4. **В стенд.** Сом — высота 520 px, 96 цветов без растра (`dt-som-1…4.png`: ждёт, стучит, кивает, хрустит);
   головы для тетради и открытки — верх 42 % вокруг середины головы, 132×120 (`dt-head-1/3/4.png`). Пёс — длинная
   сторона 240 px, спящий и едящий отражены мордой вправо, к миске (`../dog/dog-1…3.png`: спит, сидит и ждёт, ест).

Скрипты (вне git): `runs/dt/gen.py`, `up.py`, `cut.py`, `prep.py`; сырые листы — `runs/dt/*.png`.
Середина головы по ширине картинки (для облака и рамки) — `GUEST_ART.head` в `guest.js`.
