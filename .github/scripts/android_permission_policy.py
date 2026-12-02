#!/usr/bin/env python3
"""Shared source/merged-manifest bounds for Nearby and opt-in match notifications."""
from pathlib import Path
import sys
import xml.etree.ElementTree as ET

A = "{http://schemas.android.com/apk/res/android}"
LEGACY = tuple("android.permission." + name for name in (
    "BLUETOOTH", "BLUETOOTH_ADMIN", "ACCESS_FINE_LOCATION",
))
NEARBY = LEGACY + tuple("android.permission." + name for name in (
    "BLUETOOTH_SCAN", "BLUETOOTH_ADVERTISE", "BLUETOOTH_CONNECT",
))
CONTINUITY = tuple("android.permission." + name for name in (
    "FOREGROUND_SERVICE", "FOREGROUND_SERVICE_CONNECTED_DEVICE", "CHANGE_NETWORK_STATE",
))
NOTIFICATIONS = ("android.permission.POST_NOTIFICATIONS", "com.google.android.c2dm.permission.RECEIVE")
CORE_SOURCE = {
    "android.permission.INTERNET",
    "com.android.vending.BILLING",
    "com.google.android.gms.permission.AD_ID",
}
PRODUCT_MANIFEST = Path(__file__).resolve().parents[2] / "apps/simple-games/android/app/src/main/AndroidManifest.xml"


def permissions(root):
    return [el for tag in ("uses-permission", "uses-permission-sdk-23") for el in root.findall(tag)]


def nearby_errors(root):
    errors = []
    elements = permissions(root)
    for name in NEARBY + CONTINUITY:
        declarations = [el for el in elements if el.get(A + "name") == name]
        if len(declarations) != 1:
            errors.append(f"Nearby 権限は一度だけ宣言する必要があります: {name}")
            continue
        permission = declarations[0]
        expected_max = "30" if name in LEGACY else None
        if permission.get(A + "maxSdkVersion") != expected_max:
            errors.append(f"Nearby 権限の maxSdkVersion が不正です: {name} (expected {expected_max})")
        flags = permission.get(A + "usesPermissionFlags")
        if name == "android.permission.BLUETOOTH_SCAN":
            if flags not in ("neverForLocation", "0x00010000", "65536"):
                errors.append("BLUETOOTH_SCAN には neverForLocation が必要です")
        elif flags is not None:
            errors.append(f"Nearby 権限に予期しない usesPermissionFlags があります: {name}")

    for name in ("android.hardware.bluetooth_le", "android.hardware.bluetooth", "android.hardware.location"):
        declarations = [el for el in root.findall("uses-feature") if el.get(A + "name") == name]
        if len(declarations) != 1 or declarations[0].get(A + "required") != "false":
            errors.append(f"Nearby hardware feature は required=false で一度だけ宣言してください: {name}")
    for feature in root.findall("uses-feature"):
        if (feature.get(A + "name") or "").startswith(("android.hardware.bluetooth", "android.hardware.location")) and feature.get(A + "required") != "false":
            errors.append("Bluetooth/location hardware を製品全体の必須条件にできません")
    services = root.findall("application/service")
    nearby = [el for el in services if el.get(A + "name") in (
        ".nearby.NearbyConnectionService", "com.pixapps.simplegames.nearby.NearbyConnectionService",
    )]
    if len(nearby) != 1 or any(nearby[0].get(A + key) != value for key, value in (
        ("exported", "false"), ("foregroundServiceType", "connectedDevice"), ("stopWithTask", "true"),
    )):
        errors.append("NearbyConnectionService は private / connectedDevice / stopWithTask=true の一件だけにしてください")
    return errors


def notification_errors(root, *, merged=False):
    errors = []
    for name in NOTIFICATIONS if merged else NOTIFICATIONS[:1]:
        declarations = [el for el in permissions(root) if el.get(A + "name") == name]
        if len(declarations) != 1 or declarations[0].get(A + "maxSdkVersion") is not None:
            errors.append(f"通知権限は上限なしで一度だけ宣言してください: {name}")
    app = root.find("application")
    if app is None:
        return errors + ["通知 application 設定がありません"]
    for key in ("firebase_messaging_auto_init_enabled", "firebase_analytics_collection_enabled"):
        declarations = [el for el in app.findall("meta-data") if el.get(A + "name") == key]
        if len(declarations) != 1 or declarations[0].get(A + "value") != "false":
            errors.append(f"{key} は false で一度だけ宣言してください")
    services = [el for el in app.findall("service") if el.get(A + "name") in (
        ".notifications.MatchMessagingService", "com.pixapps.simplegames.notifications.MatchMessagingService")]
    if len(services) != 1 or services[0].get(A + "exported") != "false":
        errors.append("MatchMessagingService は exported=false の一件だけにしてください")
    elif [el.get(A + "name") for el in services[0].findall("intent-filter/action")] != ["com.google.firebase.MESSAGING_EVENT"]:
        errors.append("MatchMessagingService の受信 action が不正です")
    return errors


def source_errors(root, *, is_product):
    allowed = CORE_SOURCE | (set(NEARBY + CONTINUITY + NOTIFICATIONS) | {"android.permission.ACCESS_NETWORK_STATE"} if is_product else set())
    errors = [f"許可リスト外の権限: {el.get(A + 'name')}" for el in permissions(root) if el.get(A + "name") not in allowed]
    if is_product:
        errors.extend(nearby_errors(root))
        errors.extend(notification_errors(root))
    return errors


def main(paths):
    failed = False
    for path in paths:
        source = Path(path)
        if not source.is_file():
            print(f"manifest が見つかりません: {path}")
            failed = True
            continue
        try:
            errors = source_errors(ET.parse(source).getroot(), is_product=source.resolve() == PRODUCT_MANIFEST)
        except ET.ParseError as error:
            errors = [f"manifest XML が不正です: {error}"]
        for error in errors:
            print(f"{path}: {error}")
        failed |= bool(errors)
    return int(failed)


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
