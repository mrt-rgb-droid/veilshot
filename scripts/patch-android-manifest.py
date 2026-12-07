#!/usr/bin/env python3
"""Patches generated Tauri Android project:
1. AndroidManifest.xml: removes INTERNET, sets allowBackup="false", adds ACTION_SEND & ACTION_EDIT
2. MainActivity.kt: reads shared image URI (ACTION_SEND / ACTION_EDIT) and sends Base64 to WebView
"""

import re
import sys
from pathlib import Path


def patch_manifest(path: Path) -> None:
    xml = path.read_text(encoding="utf-8")
    xml = re.sub(r'<uses-permission[^>]*android\.permission\.INTERNET[^>]*/>\s*', "", xml)

    if 'android:allowBackup="true"' in xml:
        xml = xml.replace('android:allowBackup="true"', 'android:allowBackup="false"')
    elif "<application" in xml and "android:allowBackup=" not in xml:
        xml = xml.replace("<application", '<application android:allowBackup="false"', 1)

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


def patch_main_activity(gen_android_dir: Path) -> None:
    candidates = list(gen_android_dir.rglob("MainActivity.kt"))
    if not candidates:
        return
    kt_path = candidates[0]
    src = kt_path.read_text(encoding="utf-8")
    pkg_match = re.search(r"^package\s+([\w.]+)", src, re.MULTILINE)
    pkg = pkg_match.group(1) if pkg_match else "org.veilshot.app"

    kotlin_code = f"""package {pkg}

import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.util.Base64
import android.webkit.WebView

class MainActivity : TauriActivity() {{
  private var pendingImageDataUrl: String? = null
  private var tauriWebView: WebView? = null

  override fun onCreate(savedInstanceState: Bundle?) {{
    super.onCreate(savedInstanceState)
    extractSharedImage(intent)
  }}

  override fun onNewIntent(intent: Intent) {{
    super.onNewIntent(intent)
    setIntent(intent)
    extractSharedImage(intent)
    deliverPendingImage()
  }}

  override fun onWebViewCreate(webView: WebView) {{
    super.onWebViewCreate(webView)
    tauriWebView = webView
    webView.postDelayed({{ deliverPendingImage() }}, 700)
  }}

  private fun extractSharedImage(intent: Intent?) {{
    if (intent == null) return
    val uri: Uri? = when (intent.action) {{
      Intent.ACTION_SEND -> {{
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {{
          intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
        }} else {{
          @Suppress("DEPRECATION")
          intent.getParcelableExtra(Intent.EXTRA_STREAM)
        }}
      }}
      Intent.ACTION_EDIT, Intent.ACTION_VIEW -> intent.data
      else -> null
    }}
    if (uri == null) return
    try {{
      val mime = contentResolver.getType(uri) ?: "image/png"
      val bytes = contentResolver.openInputStream(uri)?.use {{ it.readBytes() }} ?: return
      val b64 = Base64.encodeToString(bytes, Base64.NO_WRAP)
      pendingImageDataUrl = "data:$mime;base64,$b64"
    }} catch (_: Exception) {{}}
  }}

  private fun deliverPendingImage() {{
    val dataUrl = pendingImageDataUrl ?: return
    val wv = tauriWebView ?: return
    pendingImageDataUrl = null
    val js = "window.__VEILSHOT_SHARED_IMAGE__ = '$dataUrl'; window.dispatchEvent(new CustomEvent('veilshot-shared-image', {{ detail: '$dataUrl' }}));"
    wv.post {{ wv.evaluateJavascript(js, null) }}
  }}
}}
"""
    kt_path.write_text(kotlin_code, encoding="utf-8")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("Usage: patch-android-manifest.py <path-to-AndroidManifest.xml>")
    manifest_path = Path(sys.argv[1])
    patch_manifest(manifest_path)
    gen_dir = manifest_path.parent.parent.parent.parent
    patch_main_activity(gen_dir)
