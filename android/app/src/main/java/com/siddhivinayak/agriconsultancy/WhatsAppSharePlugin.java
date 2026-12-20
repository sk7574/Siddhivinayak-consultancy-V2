package com.siddhivinayak.agriconsultancy;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.text.TextUtils;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;

@CapacitorPlugin(name = "WhatsAppShare")
public class WhatsAppSharePlugin extends Plugin {

    private static final String WHATSAPP_PACKAGE = "com.whatsapp";
    private static final String WHATSAPP_BUSINESS_PACKAGE = "com.whatsapp.w4b";

    @PluginMethod
    public void shareImageToWhatsApp(PluginCall call) {
        String fileUriString = call.getString("fileUri", "");
        String jid = call.getString("jid", "");

        if (TextUtils.isEmpty(fileUriString) || TextUtils.isEmpty(jid) || !jid.endsWith("@s.whatsapp.net")) {
            JSObject result = new JSObject();
            result.put("opened", false);
            result.put("reason", "invalid_args");
            result.put("message", "Invalid file URI or farmer WhatsApp number.");
            call.resolve(result);
            return;
        }

        Activity activity = getActivity();
        Context context = getContext();
        if (activity == null || context == null || activity.isFinishing()) {
            JSObject result = new JSObject();
            result.put("opened", false);
            result.put("reason", "launch_failed");
            result.put("message", "App activity is unavailable.");
            call.resolve(result);
            return;
        }

        try {
            Uri contentUri = resolveShareableContentUri(context, fileUriString);
            if (contentUri == null) {
                JSObject result = new JSObject();
                result.put("opened", false);
                result.put("reason", "launch_failed");
                result.put("message", "Could not locate generated schedule image file.");
                call.resolve(result);
                return;
            }

            PackageManager pm = context.getPackageManager();
            String targetPackage = resolveWhatsAppPackage(pm, contentUri, jid);
            if (targetPackage == null) {
                JSObject result = new JSObject();
                result.put("opened", false);
                result.put("reason", "whatsapp_not_installed");
                result.put("message", "WhatsApp is not installed on this device.");
                call.resolve(result);
                return;
            }

            Intent intent = buildWhatsAppSendIntent(targetPackage, contentUri, jid);
            try {
                context.grantUriPermission(targetPackage, contentUri, Intent.FLAG_GRANT_READ_URI_PERMISSION);
            } catch (Exception ignored) {
                // Intent flags and ClipData also grant read URI permission to target package
            }

            activity.startActivity(intent);

            JSObject result = new JSObject();
            result.put("opened", true);
            result.put("packageName", targetPackage);
            call.resolve(result);
        } catch (ActivityNotFoundException ex) {
            JSObject result = new JSObject();
            result.put("opened", false);
            result.put("reason", "whatsapp_not_installed");
            result.put("message", "WhatsApp is not installed on this device.");
            call.resolve(result);
        } catch (Exception ex) {
            JSObject result = new JSObject();
            result.put("opened", false);
            result.put("reason", "launch_failed");
            result.put(
                "message",
                ex.getMessage() != null ? ex.getMessage() : "Could not open WhatsApp chat directly."
            );
            call.resolve(result);
        }
    }

    private Intent buildWhatsAppSendIntent(String targetPackage, Uri contentUri, String jid) {
        Intent intent = new Intent(Intent.ACTION_SEND);
        intent.setType("image/png");
        intent.setPackage(targetPackage);
        intent.putExtra("jid", jid);
        intent.putExtra(Intent.EXTRA_STREAM, contentUri);
        intent.setClipData(ClipData.newRawUri("Schedule Image", contentUri));
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        return intent;
    }

    private String resolveWhatsAppPackage(PackageManager pm, Uri contentUri, String jid) {
        String[] candidates = new String[] { WHATSAPP_PACKAGE, WHATSAPP_BUSINESS_PACKAGE };
        for (String pkg : candidates) {
            if (!isPackageInstalled(pm, pkg)) {
                continue;
            }
            Intent testIntent = buildWhatsAppSendIntent(pkg, contentUri, jid);
            if (testIntent.resolveActivity(pm) != null) {
                return pkg;
            }
        }
        return null;
    }

    private boolean isPackageInstalled(PackageManager pm, String packageName) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                pm.getPackageInfo(packageName, PackageManager.PackageInfoFlags.of(0));
            } else {
                getPackageInfoLegacy(pm, packageName);
            }
            return true;
        } catch (PackageManager.NameNotFoundException e) {
            return false;
        }
    }

    @SuppressWarnings("deprecation")
    private void getPackageInfoLegacy(PackageManager pm, String packageName)
        throws PackageManager.NameNotFoundException {
        pm.getPackageInfo(packageName, 0);
    }

    private Uri resolveShareableContentUri(Context context, String rawUri) {
        Uri parsed = Uri.parse(rawUri);
        if ("content".equalsIgnoreCase(parsed.getScheme())) {
            return parsed;
        }
        String filePath = "file".equalsIgnoreCase(parsed.getScheme()) ? parsed.getPath() : rawUri;
        if (TextUtils.isEmpty(filePath)) {
            return null;
        }
        File file = new File(filePath);
        if (!file.exists() || !file.isFile() || file.length() <= 0) {
            return null;
        }
        return FileProvider.getUriForFile(
            context,
            context.getPackageName() + ".fileprovider",
            file
        );
    }
}
