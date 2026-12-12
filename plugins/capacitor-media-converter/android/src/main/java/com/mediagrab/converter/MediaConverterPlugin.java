package com.mediagrab.converter;

import android.content.ContentValues;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.OpenableColumns;

import androidx.activity.result.ActivityResult;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.arthenica.ffmpegkit.FFmpegKit;
import com.arthenica.ffmpegkit.FFmpegSession;
import com.arthenica.ffmpegkit.FFprobeKit;
import com.arthenica.ffmpegkit.MediaInformation;
import com.arthenica.ffmpegkit.MediaInformationSession;
import com.arthenica.ffmpegkit.ReturnCode;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.Locale;

@CapacitorPlugin(name = "MediaConverter")
public class MediaConverterPlugin extends Plugin {
    private Uri selectedUri;
    private volatile long activeSessionId = -1;
    private volatile boolean cancelled = false;

    @PluginMethod
    public void pickVideo(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("video/*");
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
        startActivityForResult(call, intent, "handlePickResult");
    }

    @ActivityCallback
    private void handlePickResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != android.app.Activity.RESULT_OK || result.getData() == null || result.getData().getData() == null) {
            call.reject("انتخاب فایل لغو شد.");
            return;
        }
        selectedUri = result.getData().getData();
        try {
            getContext().getContentResolver().takePersistableUriPermission(selectedUri, Intent.FLAG_GRANT_READ_URI_PERMISSION);
        } catch (Exception ignored) {}
        JSObject out = new JSObject();
        out.put("uri", selectedUri.toString());
        out.put("name", queryName(selectedUri));
        out.put("size", querySize(selectedUri));
        call.resolve(out);
    }

    @PluginMethod
    public void convert(PluginCall call) {
        String uriText = call.getString("uri");
        String mode = call.getString("mode", "mp4");
        String quality = call.getString("quality", "720");
        String compression = call.getString("compression", "balanced");
        if (uriText == null || uriText.trim().isEmpty()) {
            call.reject("ابتدا یک ویدئو انتخاب کنید.");
            return;
        }
        final Uri sourceUri;
        try { sourceUri = Uri.parse(uriText); }
        catch (Exception e) { call.reject("آدرس فایل معتبر نیست."); return; }

        cancelled = false;
        new Thread(() -> {
            File input = null;
            File output = null;
            try {
                input = copyToCache(sourceUri);
                String extension = "mp3".equals(mode) ? "mp3" : "mp4";
                output = new File(getContext().getCacheDir(), "mg_" + System.currentTimeMillis() + "." + extension);
                final File inputFile = input;
                final File outputFile = output;

                FFprobeKit.getMediaInformationAsync(inputFile.getAbsolutePath(), probeSession -> {
                    double durationSeconds = 0;
                    try {
                        MediaInformation info = probeSession.getMediaInformation();
                        if (info != null && info.getDuration() != null) durationSeconds = Double.parseDouble(info.getDuration());
                    } catch (Exception ignored) {}
                    final double duration = durationSeconds;
                    runFfmpeg(inputFile, outputFile, mode, quality, compression, duration, false, call);
                });
            } catch (Exception e) {
                if (input != null) input.delete();
                if (output != null) output.delete();
                call.reject("آماده‌سازی فایل ناموفق بود: " + e.getMessage());
            }
        }).start();
    }

    private void runFfmpeg(File input, File output, String mode, String quality, String compression,
                           double duration, boolean softwareFallback, PluginCall call) {
        String[] args;
        if ("mp3".equals(mode)) {
            args = new String[]{"-y", "-i", input.getAbsolutePath(), "-vn", "-map", "0:a:0",
                    "-c:a", "libmp3lame", "-q:a", "2", "-id3v2_version", "3", output.getAbsolutePath()};
        } else {
            int maxSide;
            String bitrate;
            if ("compress".equals(mode)) {
                if ("small".equals(compression)) { maxSide = 854; bitrate = "900k"; }
                else if ("high".equals(compression)) { maxSide = 1920; bitrate = "4500k"; }
                else { maxSide = 1280; bitrate = "2200k"; }
            } else {
                if ("480".equals(quality)) { maxSide = 854; bitrate = "1000k"; }
                else if ("1080".equals(quality)) { maxSide = 1920; bitrate = "4500k"; }
                else { maxSide = 1280; bitrate = "2200k"; }
            }
            String scale = "scale=w='if(gte(iw,ih),min(iw," + maxSide + "),-2)':h='if(gte(iw,ih),-2,min(ih," + maxSide + "))'";
            String videoCodec = softwareFallback ? "libopenh264" : "h264_mediacodec";
            args = new String[]{"-y", "-i", input.getAbsolutePath(), "-map", "0:v:0", "-map", "0:a?",
                    "-vf", scale, "-c:v", videoCodec, "-b:v", bitrate, "-maxrate", bitrate,
                    "-bufsize", "2M", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "128k",
                    "-movflags", "+faststart", output.getAbsolutePath()};
        }

        FFmpegSession running = FFmpegKit.executeWithArgumentsAsync(args, session -> {
            activeSessionId = -1;
            if (cancelled) {
                output.delete();
                call.reject("تبدیل لغو شد.");
                input.delete();
                return;
            }
            if (ReturnCode.isSuccess(session.getReturnCode()) && output.exists() && output.length() > 0) {
                try {
                    Uri saved = saveToMediaGrab(output, output.getName());
                    JSObject result = new JSObject();
                    result.put("uri", saved.toString());
                    result.put("name", output.getName());
                    result.put("size", output.length());
                    call.resolve(result);
                } catch (Exception e) {
                    call.reject("فایل ساخته شد اما ذخیره آن ناموفق بود: " + e.getMessage());
                }
                output.delete();
            } else if (!"mp3".equals(mode) && !softwareFallback && !cancelled) {
                output.delete();
                runFfmpeg(input, output, mode, quality, compression, duration, true, call);
                return;
            } else {
                String detail = session.getFailStackTrace();
                call.reject("تبدیل ناموفق بود. " + (detail == null ? "فرمت فایل یا کدک پشتیبانی نمی‌شود." : detail));
            }
            input.delete();
        }, null, statistics -> {
            long elapsed = (long) statistics.getTime();
            int percent = duration > 0 ? (int) Math.min(99, Math.max(0, (elapsed / 1000.0) * 100.0 / duration)) : 0;
            JSObject progress = new JSObject();
            progress.put("percent", percent);
            progress.put("elapsedMs", elapsed);
            progress.put("speed", statistics.getSpeed());
            notifyListeners("conversionProgress", progress);
        });
        activeSessionId = running.getSessionId();
    }

    @PluginMethod
    public void cancel(PluginCall call) {
        cancelled = true;
        if (activeSessionId >= 0) FFmpegKit.cancel(activeSessionId);
        call.resolve();
    }

    private File copyToCache(Uri uri) throws Exception {
        String name = queryName(uri);
        String ext = name.contains(".") ? name.substring(name.lastIndexOf('.')) : ".media";
        File target = new File(getContext().getCacheDir(), "mg_input_" + System.currentTimeMillis() + ext);
        try (InputStream in = getContext().getContentResolver().openInputStream(uri);
             OutputStream out = new FileOutputStream(target)) {
            if (in == null) throw new Exception("خواندن فایل ممکن نیست.");
            byte[] buffer = new byte[1024 * 1024];
            int read;
            while ((read = in.read(buffer)) != -1) out.write(buffer, 0, read);
        }
        return target;
    }

    private Uri saveToMediaGrab(File source, String name) throws Exception {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            ContentValues values = new ContentValues();
            values.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
            values.put(MediaStore.MediaColumns.MIME_TYPE, name.toLowerCase(Locale.ROOT).endsWith(".mp3") ? "audio/mpeg" : "video/mp4");
            values.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOCUMENTS + "/MediaGrab");
            values.put(MediaStore.MediaColumns.IS_PENDING, 1);
            Uri collection = MediaStore.Downloads.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
            Uri target = getContext().getContentResolver().insert(collection, values);
            if (target == null) throw new Exception("ساخت فایل خروجی در پوشه MediaGrab ممکن نشد.");
            try (InputStream in = new java.io.FileInputStream(source);
                 OutputStream out = getContext().getContentResolver().openOutputStream(target, "w")) {
                if (out == null) throw new Exception("نوشتن فایل خروجی ممکن نیست.");
                byte[] buffer = new byte[1024 * 1024];
                int read;
                while ((read = in.read(buffer)) != -1) out.write(buffer, 0, read);
            }
            ContentValues done = new ContentValues();
            done.put(MediaStore.MediaColumns.IS_PENDING, 0);
            getContext().getContentResolver().update(target, done, null, null);
            return target;
        }
        File folder = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOCUMENTS), "MediaGrab");
        if (!folder.exists() && !folder.mkdirs()) throw new Exception("ساخت پوشه خروجی ممکن نشد.");
        File target = new File(folder, name);
        try (InputStream in = new java.io.FileInputStream(source); OutputStream out = new FileOutputStream(target)) {
            byte[] buffer = new byte[65536]; int read;
            while ((read = in.read(buffer)) != -1) out.write(buffer, 0, read);
        }
        return Uri.fromFile(target);
    }

    private String queryName(Uri uri) {
        try (Cursor cursor = getContext().getContentResolver().query(uri, null, null, null, null)) {
            if (cursor != null && cursor.moveToFirst()) {
                int index = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                if (index >= 0) return cursor.getString(index);
            }
        } catch (Exception ignored) {}
        return "selected-video.mp4";
    }

    private long querySize(Uri uri) {
        try (Cursor cursor = getContext().getContentResolver().query(uri, null, null, null, null)) {
            if (cursor != null && cursor.moveToFirst()) {
                int index = cursor.getColumnIndex(OpenableColumns.SIZE);
                if (index >= 0) return cursor.getLong(index);
            }
        } catch (Exception ignored) {}
        return 0;
    }
}
