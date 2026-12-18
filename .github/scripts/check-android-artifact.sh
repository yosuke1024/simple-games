#!/usr/bin/env bash
# Android release APK の権限・SDK・プラグインを検査する。
#   bash .github/scripts/check-android-artifact.sh [path/to/android/app]
set -euo pipefail
cd "$(dirname "$0")/../.."

app="${1:-apps/simple-games/android/app}"
# 署名済みなら app-release.apk、署名 secret の無いビルド(PR の検査・手動実行)では
# app-release-unsigned.apk。中身の検査にはどちらでもよい。
apk="$(find "$app/build/outputs/apk/release" -maxdepth 1 -name 'app-release*.apk' 2>/dev/null | head -n 1)"
manifest="$(find "$app/build/intermediates/merged_manifests/release" -name AndroidManifest.xml 2>/dev/null | head -n 1)"
[ -n "$apk" ] && [ -f "$apk" ] || { echo "::error::release の APK がありません(先に assembleRelease)"; exit 1; }
[ -n "$manifest" ] || { echo "::error::release の merged manifest が見つかりません"; exit 1; }

# 権限の許可リスト。2026-09-27 の main(Meta なし)の merged manifest を実測して作った。
#   INTERNET / BILLING / ACCESS_NETWORK_STATE / VIBRATE — アプリと Capacitor プラグイン
#   AD_ID / ACCESS_ADSERVICES_* / WAKE_LOCK / FOREGROUND_SERVICE /
#   DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION — AdMob(play-services-ads)と androidx
allowed_common=(
  android.permission.INTERNET
  com.android.vending.BILLING
  android.permission.ACCESS_NETWORK_STATE
  android.permission.VIBRATE
  com.google.android.gms.permission.AD_ID
  android.permission.ACCESS_ADSERVICES_AD_ID
  android.permission.ACCESS_ADSERVICES_ATTRIBUTION
  android.permission.ACCESS_ADSERVICES_TOPICS
  android.permission.WAKE_LOCK
  android.permission.FOREGROUND_SERVICE
  com.pixapps.simplegames.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION
)
# Nearby Play: user-started create/join, with connected-device continuity. The manifest constraints below
# are part of this allow-list; merely declaring an unrestricted location/BT permission
# is not sufficient. No background location or target-37 local-network permission.
python3 - "$manifest" "${allowed_common[*]}" <<'PY'
import sys
import xml.etree.ElementTree as ET
sys.path.insert(0, '.github/scripts')
from android_permission_policy import NEARBY, CONTINUITY, NOTIFICATIONS, nearby_errors, notification_errors, permissions

path, common = sys.argv[1], sys.argv[2].split()
A = '{http://schemas.android.com/apk/res/android}'
root = ET.parse(path).getroot()
app = root.find('application')
errors = []

allowed = set(common) | set(NEARBY + CONTINUITY + NOTIFICATIONS)
perms = sorted({p.get(A + 'name') or '(missing name)' for p in permissions(root)})
for p in perms:
    if p not in allowed:
        errors.append(f'許可リスト外の権限: {p}')

errors.extend(nearby_errors(root))
errors.extend(notification_errors(root, merged=True))

raw = open(path, encoding='utf-8').read()
if 'com.facebook' in raw:
    errors.append('manifest に com.facebook が現れます')

queries = root.findall('queries')
q_providers = sorted({p.get(A + 'authorities') or '' for q in queries for p in q.findall('provider')})
q_packages = sorted({p.get(A + 'name') or '' for q in queries for p in q.findall('package')})
want_providers = []
if q_providers != want_providers:
    errors.append(f'<queries> の provider が想定と違います(想定: {want_providers}、実際: {q_providers})')
if q_packages:
    errors.append(f'<queries> に package があります(他のアプリの可視範囲が広がります): {q_packages}')

print(f'merged manifest: {path}')
print('permissions: ' + ', '.join(perms))
print('queried providers: ' + (', '.join(q_providers) or '(none)'))
if errors:
    for e in errors:
        print(f'::error::{e}')
    sys.exit(1)
PY

# dex に Meta SDK のクラスがあるか。R8 は名前を縮めるが、SDK 自身の consumer rules が
# `com.facebook.core.Core` などを名前ごと残すので、入っていれば必ず見える。
listing="$(mktemp)"
trap 'rm -f "$listing"' EXIT
unzip -Z1 "$apk" > "$listing"
# 数えるのは Meta のクラス記述子(`Lcom/facebook/…;`)の種類。
meta_refs="$(
  while IFS= read -r dex; do
    unzip -p "$apk" "$dex" | LC_ALL=C grep -a -o 'Lcom/facebook/[A-Za-z0-9_/$]*;' || true
  done < <(grep -E '^classes[0-9]*\.dex$' "$listing") | sort -u | wc -l | tr -d ' '
)"
if [ "$meta_refs" -ne 0 ]; then
  echo "::error::Meta なしのビルドの dex に com/facebook のクラスがあります($meta_refs 箇所)"
  exit 1
fi
echo "dex の com/facebook クラス記述子: $meta_refs 種類"
# The registered product plugin must survive R8; the isolated prototype must not ship.
native_descriptors="$(
  while IFS= read -r dex; do
    unzip -p "$apk" "$dex" | LC_ALL=C grep -a -o 'Lcom/pixapps/[A-Za-z0-9_/$]*;' || true
  done < <(grep -E '^classes[0-9]*\.dex$' "$listing") | sort -u
)"
if ! grep -q '^Lcom/pixapps/simplegames/nearby/NearbyPlayPlugin;$' <<< "$native_descriptors"; then
  echo "::error::製品 NearbyPlayPlugin が release dex にありません"
  exit 1
fi
if grep -q '^Lcom/pixapps/nearbypoc/' <<< "$native_descriptors"; then
  echo "::error::隔離 PoC の native クラスが製品 release dex に混入しています"
  exit 1
fi
for component in MatchNotificationsPlugin MatchMessagingService; do
  if ! grep -q "^Lcom/pixapps/simplegames/notifications/$component;$" <<< "$native_descriptors"; then
    echo "::error::通知の $component が release dex にありません"
    exit 1
  fi
done
echo "Nearby product plugin: present; prototype native package: absent"
# Capacitor reads its plugin annotations at run time. In 1.7.0 R8's optimizer saw no
# instance of them and compiled Bridge.getPermissionStates to `throw null`, so every
# permission check crashed (Nearby over Bluetooth). proguard-rules.pro keeps the
# annotation interfaces; a kept interface keeps its name, so the mapping shows it as
# `X -> X:`. If the keep goes missing, R8 renames it (1.7.0: `-> n3.b:`) and this fails.
mapping="$app/build/outputs/mapping/release/mapping.txt"
[ -f "$mapping" ] || { echo "::error::R8 の mapping がありません($mapping)"; exit 1; }
for annotation in \
  com.getcapacitor.annotation.CapacitorPlugin \
  com.getcapacitor.annotation.Permission \
  com.getcapacitor.annotation.PermissionCallback \
  com.getcapacitor.annotation.ActivityCallback \
  com.getcapacitor.PluginMethod \
  com.getcapacitor.NativePlugin; do
  if ! grep -qxF "$annotation -> $annotation:" "$mapping"; then
    echo "::error::R8 が Capacitor の注釈 $annotation を残していません(proguard-rules.pro の keep を確認。権限の確認が throw null になる)"
    exit 1
  fi
done
echo "Capacitor annotation interfaces: kept by R8"
echo "APK: $(wc -c < "$apk" | tr -d ' ') bytes"
echo "Android 成果物の検査を通過しました。"
