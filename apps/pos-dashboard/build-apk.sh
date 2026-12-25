#!/bin/bash
set -e

export JAVA_HOME="${JAVA_HOME:-$HOME/.local/jdk21/Contents/Home}"
export ANDROID_HOME="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
export ANDROID_SDK_ROOT="$ANDROID_HOME"
export PATH="$JAVA_HOME/bin:$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/platform-tools:$PATH"

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$SCRIPT_DIR"

echo "☕ JAVA_HOME: $JAVA_HOME"
echo "🤖 ANDROID_HOME: $ANDROID_HOME"

echo "1/3 Building web assets..."
pnpm build

echo "2/3 Syncing Capacitor Android (Live URL: ${CAP_SERVER_URL:-https://os.meraselfstudio.com})..."
npx cap sync android

echo "3/3 Building Android APK..."
cd android
chmod +x gradlew
./gradlew assembleDebug

OUT_APK="$SCRIPT_DIR/mera-pos-android.apk"
cp app/build/outputs/apk/debug/app-debug.apk "$OUT_APK"
echo ""
echo "✅ APK berhasil dibuat:"
echo "   $OUT_APK"
echo ""
echo "💡 Cara install ke tablet Android:"
echo "   - Kirim file mera-pos-android.apk ke tablet (WhatsApp/Drive/USB) lalu tap untuk install, ATAU"
echo "   - Hubungkan tablet via USB Debugging lalu jalankan: adb install -r \"$OUT_APK\""
