#!/usr/bin/env python3
import sys
from pathlib import Path

p = Path(sys.argv[1])
xml = p.read_text(encoding="utf-8")
intent = (
    '            <intent-filter>
'
    '                <action android:name="android.intent.action.SEND" />
'
    '                <category android:name="android.intent.category.DEFAULT" />
'
    '                <data android:mimeType="image/*" />
'
    '            </intent-filter>
'
    '            <intent-filter>
'
    '                <action android:name="android.intent.action.EDIT" />
'
    '                <category android:name="android.intent.category.DEFAULT" />
'
    '                <data android:mimeType="image/*" />
'
    '            </intent-filter>
'
    '        </activity>'
)
if "android.intent.action.SEND" not in xml and "</activity>" in xml:
    xml = xml.replace("</activity>", intent, 1)
    p.write_text(xml, encoding="utf-8")
