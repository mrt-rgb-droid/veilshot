#!/usr/bin/env python3
"""Patches generated Tauri Android project:
1. AndroidManifest.xml:
   - Removes INTERNET, sets allowBackup="false", adds ACTION_SEND & ACTION_EDIT
   - Adds <queries> for Android 11+ share target visibility
   - Registers dedicated FileProvider for zero-save direct sharing
2. res/xml/veilshot_file_paths.xml: exposes external-cache-path and cache-path to FileProvider.
3. app/build.gradle.kts (or build.gradle): adds bundled offline ML Kit Text Recognition v2.
4. app/proguard-rules.pro: preserves VeilShotAndroidBridge & ML Kit classes in release builds.
5. MainActivity.kt:
   - Receives shared/edited images (ACTION_SEND / ACTION_EDIT) and sends Base64 to WebView.
   - Exposes window.VeilShotAndroid.recognizeText(base64) using 100% offline bundled ML Kit OCR.
   - Exposes window.VeilShotAndroid.shareImage(base64, mime, filename) using AndroidX ShareCompat
     + externalCacheDir FileProvider (fixes Huawei HarmonyOS / EMUI / Android 11+ preview & sharing).
   - Exposes window.VeilShotAndroid.saveImage(base64, mime, filename) via MediaStore (Android 10+ zero-permission).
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

    # Android 11+ package visibility for share targets
    queries_block = (
        "    <queries>\n"
        "        <intent>\n"
        '            <action android:name="android.intent.action.SEND" />\n'
        '            <data android:mimeType="*/*" />\n'
        "        </intent>\n"
        "    </queries>\n"
        "    <application"
    )
    if "<queries>" not in xml and "<application" in xml:
        xml = xml.replace("<application", queries_block, 1)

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

    provider_block = (
        "        <provider\n"
        '            android:name="androidx.core.content.FileProvider"\n'
        '            android:authorities="${applicationId}.veilshot.fileprovider"\n'
        '            android:exported="false"\n'
        '            android:grantUriPermissions="true">\n'
        "            <meta-data\n"
        '                android:name="android.support.FILE_PROVIDER_PATHS"\n'
        '                android:resource="@xml/veilshot_file_paths" />\n'
        "        </provider>\n"
        "    </application>"
    )
    if "veilshot.fileprovider" not in xml and "</application>" in xml:
        xml = xml.replace("</application>", provider_block, 1)

    path.write_text(xml, encoding="utf-8")


def write_file_paths_xml(manifest_path: Path) -> None:
    res_xml_dir = manifest_path.parent / "res" / "xml"
    res_xml_dir.mkdir(parents=True, exist_ok=True)
    xml_path = res_xml_dir / "veilshot_file_paths.xml"
    xml_path.write_text(
        '<?xml version="1.0" encoding="utf-8"?>\n'
        "<paths>\n"
        '    <external-cache-path name="ext_shared_images" path="shared/" />\n'
        '    <cache-path name="shared_images" path="shared/" />\n'
        "</paths>\n",
        encoding="utf-8",
    )


def patch_gradle_and_proguard(gen_android_dir: Path) -> None:
    mlkit_dep_kts = '    implementation("com.google.mlkit:text-recognition:16.0.1")'
    mlkit_dep_groovy = "    implementation 'com.google.mlkit:text-recognition:16.0.1'"

    for name, dep_line in [("build.gradle.kts", mlkit_dep_kts), ("build.gradle", mlkit_dep_groovy)]:
        gradle_file = gen_android_dir / "app" / name
        if not gradle_file.exists():
            continue
        content = gradle_file.read_text(encoding="utf-8")
        if "com.google.mlkit:text-recognition" not in content:
            if "dependencies {" in content:
                content = content.replace("dependencies {", f"dependencies {{\n{dep_line}", 1)
            else:
                content += f"\ndependencies {{\n{dep_line}\n}}\n"
            gradle_file.write_text(content, encoding="utf-8")
        break

    proguard_file = gen_android_dir / "app" / "proguard-rules.pro"
    rules = (
        "\n# VeilShot JS Bridge & Offline ML Kit\n"
        "-keepclassmembers class * {\n"
        "    @android.webkit.JavascriptInterface <methods>;\n"
        "}\n"
        "-keep class com.google.mlkit.** { *; }\n"
    )
    existing = proguard_file.read_text(encoding="utf-8") if proguard_file.exists() else ""
    if "VeilShot JS Bridge" not in existing:
        proguard_file.write_text(existing + rules, encoding="utf-8")


def patch_main_activity(gen_android_dir: Path) -> None:
    candidates = list(gen_android_dir.rglob("MainActivity.kt"))
    if not candidates:
        return
    kt_path = candidates[0]
    src = kt_path.read_text(encoding="utf-8")
    pkg_match = re.search(r"^package\s+([\w.]+)", src, re.MULTILINE)
    pkg = pkg_match.group(1) if pkg_match else "org.veilshot.app"

    kotlin_code = f"""package {pkg}

import android.content.ClipData
import android.content.ContentValues
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.BitmapFactory
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.provider.MediaStore
import android.util.Base64
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.core.app.ShareCompat
import androidx.core.content.FileProvider
import com.google.android.gms.tasks.Tasks
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.concurrent.TimeUnit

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
    webView.addJavascriptInterface(VeilShotAndroidBridge(), "VeilShotAndroid")
    webView.postDelayed({{ deliverPendingImage() }}, 600)
  }}

  inner class VeilShotAndroidBridge {{
    @JavascriptInterface
    fun isAvailable(): Boolean = true

    @JavascriptInterface
    fun recognizeText(base64Data: String): String {{
      var bitmap: android.graphics.Bitmap? = null
      var recognizer: com.google.mlkit.vision.text.TextRecognizer? = null
      return try {{
        val bytes = Base64.decode(base64Data, Base64.DEFAULT)
        bitmap = BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
        if (bitmap == null) {{
          return JSONObject().put("ok", false).put("error", "Bitmap decode failed").toString()
        }}

        recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
        val image = InputImage.fromBitmap(bitmap, 0)
        val result = Tasks.await(recognizer.process(image), 20, TimeUnit.SECONDS)

        val out = JSONArray()
        for (block in result.textBlocks) {{
          for (line in block.lines) {{
            val box = line.boundingBox ?: continue
            val text = line.text.trim()
            if (text.isEmpty() || box.width() < 3 || box.height() < 3) continue

            val wordsArr = JSONArray()
            for (el in line.elements) {{
              val eBox = el.boundingBox ?: continue
              val wObj = JSONObject()
              wObj.put("x", eBox.left.coerceAtLeast(0))
              wObj.put("y", eBox.top.coerceAtLeast(0))
              wObj.put("width", eBox.width().coerceAtLeast(1))
              wObj.put("height", eBox.height().coerceAtLeast(1))
              wObj.put("text", el.text)
              wordsArr.put(wObj)
            }}

            val obj = JSONObject()
            obj.put("x", box.left.coerceAtLeast(0))
            obj.put("y", box.top.coerceAtLeast(0))
            obj.put("width", box.width().coerceAtLeast(1))
            obj.put("height", box.height().coerceAtLeast(1))
            obj.put("text", text)
            obj.put("words", wordsArr)
            out.put(obj)
          }}
        }}
        JSONObject().put("ok", true).put("lines", out).toString()
      }} catch (t: Throwable) {{
        JSONObject()
          .put("ok", false)
          .put("error", (t.javaClass.simpleName + ": " + (t.message ?: "OCR hatasi")))
          .toString()
      }} finally {{
        try {{ recognizer?.close() }} catch (_: Throwable) {{}}
        try {{ bitmap?.recycle() }} catch (_: Throwable) {{}}
      }}
    }}

    @JavascriptInterface
    fun shareImage(base64Data: String, mimeType: String, fileName: String): String {{
      return try {{
        val bytes = Base64.decode(base64Data, Base64.DEFAULT)
        val baseCache = externalCacheDir ?: cacheDir
        val shareDir = File(baseCache, "shared")
        if (!shareDir.exists()) shareDir.mkdirs()

        // Only prune files older than 10 minutes so active share sheets never race
        val cutoff = System.currentTimeMillis() - 10 * 60 * 1000L
        shareDir.listFiles()?.forEach {{ f ->
          if (f.lastModified() < cutoff) f.delete()
        }}

        val safeName = fileName.replace(Regex("[^a-zA-Z0-9._-]"), "_").ifEmpty {{ "veilshot.png" }}
        val resolvedMime = mimeType.ifEmpty {{ "image/png" }}
        val outFile = File(shareDir, safeName)
        outFile.writeBytes(bytes)

        val uri = FileProvider.getUriForFile(
          this@MainActivity,
          "${{packageName}}.veilshot.fileprovider",
          outFile
        )

        val baseSendIntent = ShareCompat.IntentBuilder(this@MainActivity)
          .setType(resolvedMime)
          .setStream(uri)
          .intent
          .apply {{
            putExtra(Intent.EXTRA_TITLE, safeName)
            clipData = ClipData.newUri(contentResolver, safeName, uri)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
          }}

        // Grant URI read permission to every target activity (Android 11+ & Huawei HarmonyOS)
        try {{
          val resolved = packageManager.queryIntentActivities(baseSendIntent, PackageManager.MATCH_DEFAULT_ONLY)
          for (info in resolved) {{
            val pkgName = info.activityInfo?.packageName ?: continue
            grantUriPermission(pkgName, uri, Intent.FLAG_GRANT_READ_URI_PERMISSION)
          }}
        }} catch (_: Throwable) {{}}

        val chooser = Intent.createChooser(baseSendIntent, safeName).apply {{
          addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }}

        runOnUiThread {{
          try {{
            startActivity(chooser)
          }} catch (_: Throwable) {{
            chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            startActivity(chooser)
          }}
        }}
        "OK"
      }} catch (e: Throwable) {{
        "ERR:" + (e.javaClass.simpleName + ": " + (e.message ?: "Paylaşım başlatılamadı"))
      }}
    }}

    @JavascriptInterface
    fun saveImage(base64Data: String, mimeType: String, fileName: String): String {{
      return try {{
        val bytes = Base64.decode(base64Data, Base64.DEFAULT)
        val safeName = fileName.replace(Regex("[^a-zA-Z0-9._-]"), "_").ifEmpty {{ "veilshot.png" }}
        val resolvedMime = mimeType.ifEmpty {{ "image/png" }}

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {{
          val isImage = resolvedMime.startsWith("image/") && resolvedMime != "image/x-icon"
          val collection = if (isImage) {{
            MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
          }} else {{
            MediaStore.Downloads.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
          }}
          val relPath = if (isImage) {{
            Environment.DIRECTORY_PICTURES + "/VeilShot"
          }} else {{
            Environment.DIRECTORY_DOWNLOADS + "/VeilShot"
          }}

          val values = ContentValues().apply {{
            put(MediaStore.MediaColumns.DISPLAY_NAME, safeName)
            put(MediaStore.MediaColumns.MIME_TYPE, resolvedMime)
            put(MediaStore.MediaColumns.RELATIVE_PATH, relPath)
            put(MediaStore.MediaColumns.IS_PENDING, 1)
          }}

          val resolver = contentResolver
          val itemUri = resolver.insert(collection, values)
            ?: return "ERR:MediaStore kaydı oluşturulamadı"

          resolver.openOutputStream(itemUri)?.use {{ it.write(bytes) }}
            ?: return "ERR:Dosya yazılamadı"

          values.clear()
          values.put(MediaStore.MediaColumns.IS_PENDING, 0)
          resolver.update(itemUri, values, null, null)
          "OK:$relPath/$safeName"
        }} else {{
          @Suppress("DEPRECATION")
          val dir = File(
            Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES),
            "VeilShot"
          )
          if (!dir.exists()) dir.mkdirs()
          val outFile = File(dir, safeName)
          outFile.writeBytes(bytes)
          "OK:" + outFile.absolutePath
        }}
      }} catch (e: Throwable) {{
        "ERR:" + (e.message ?: "Kaydetme hatası")
      }}
    }}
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
    }} catch (_: Throwable) {{}}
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
    write_file_paths_xml(manifest_path)
    gen_dir = manifest_path.parent.parent.parent.parent
    patch_gradle_and_proguard(gen_dir)
    patch_main_activity(gen_dir)
