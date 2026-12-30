# سيّد العناصر

لعبة فالمتصفح كتستعمل الكاميرا: كتحكم فالما، النار، الأرض والهوا بيديك ولا بجسمك كامل.

A browser game that uses the camera to bend water, fire, earth and air with your hands or your whole body.

## Games

| Game | Tracking | What you do |
|---|---|---|
| لعب حر | Hands | Free play |
| 60 ثانية | Hands | Hit targets against the clock |
| قتال بجوج | Full body | Two-player duel, first to two rounds |
| ضد الخيال | Full body | Beat four computer opponents |
| الصمود | Full body | Dodge and block for as long as you can |

## Run it

There is no build step. Serve the folder and open it in Chrome or Safari:

```sh
python3 -m http.server 8000
```

Then open <http://localhost:8000>. Browsers only allow the camera on `localhost` or over HTTPS.

## Files

- `index.html`: page, styles and menus
- `game.js`: hands, element physics, target game, main loop
- `body.js`: full-body games, walls, damage, computer opponent
- `render.js`: WebGL2 renderer
- `hands.js`: camera and MediaPipe tracking
- `sound.js`: synthesised sound effects and music
- `mp/`: MediaPipe Tasks Vision 0.10.35 and its hand and pose models

Video is processed on the device. It is not recorded or uploaded.

## Third-party

`mp/` contains [MediaPipe](https://github.com/google-ai-edge/mediapipe) by Google, under the Apache License 2.0 (see `mp/LICENSE.txt`). Fonts (Lalezar, Tajawal) load from Google Fonts.

## الجديد: العناصر حدا جسمك
- العناصر كيدورو من ورا اللاعب ومن قدامو (`super.js`، `render.js`)، بنموذج `mp/selfie_segmenter.tflite` ديال MediaPipe.
- كل عنصر عندو ضربة خارقة: تسونامي، تنين النار، زلزال، إعصار.
- الروح كتبان على الجسم، والضربات كيخليو الأثر ديالهم.
