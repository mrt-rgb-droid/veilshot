#!/usr/bin/env python3
"""Patches generated Tauri AndroidManifest.xml:
1. Removes android.permission.INTERNET (Zero-Network)
2. Sets android:allowBackup="false" (blocks cloud backup of app cache)
3. Registers ACTION_SEND & ACTION_EDIT for image/* (Share/Edit screenshot -> VeilShot)
"""

import re
import sys
from pathlib import Path


def patch_manifest(path: Path) -> None:
    xml = path.read_text(encoding="utf-8")

    # 1. Strip INTERNET permission tag (works for both single-line and multi-line XML)
    xml = re.sub(r'<uses-permission[^>]*android\.permission\.INTERNET[^>]*/>\s*', '', xml)

    # 2. Enforce allowBackup="false"
    if 'android:allowBackup="true"' in xml:
        xml = xml.replace('android:allowBackup="true"', 'android:allowBackup="false"')
    elif "<application" in xml and "android:allowBackup=" not in xml:
        xml = xml.replace("<application", '<application android:allowBackup="false"', 1)

    # 3. Add Share / Edit intent filters for images
    intent_block = (
        "            <intent-filter>\n"
        '                <action android:name="android.intent.action.SEND" />\n'
        '                <category android:name="android.intent.category.DEFAULT" />\n'
        '                <data android:mimeType="image/*" />\n'
        "            </intent-filter>\n"
        "            <intent-filter>\n"
        '                <action android:name="android.intent.action.EDIT" />\n'
        '                <category android:name="android.intent.category.DEFAULT" />\n'
        '                <data android:mimeType="image/*" />\n'
        "            </intent-filter>\n"
        "        </activity>"
    )
    if "android.intent.action.SEND" not in xml and "</activity>" in xml:
        xml = xml.replace("</activity>", intent_block, 1)

    path.write_text(xml, encoding="utf-8")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("Usage: patch-android-manifest.py <path-to-AndroidManifest.xml>")
    patch_manifest(Path(sys.argv[1]))
