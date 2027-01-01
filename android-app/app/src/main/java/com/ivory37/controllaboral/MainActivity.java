package com.ivory37.controllaboral;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.Base64;
import android.view.View;
import android.view.Window;
import android.view.Gravity;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;

import androidx.webkit.WebViewAssetLoader;

import java.io.OutputStream;

public final class MainActivity extends Activity {
    private static final String LOCAL_HOST = "appassets.androidplatform.net";
    private static final String LOCAL_PREFIX = "/assets/";
    private static final String LOCAL_URL = "https://" + LOCAL_HOST + LOCAL_PREFIX + "index.html";
    private static final String CHANNEL_ID = "control_laboral_reminders";
    private static final String BRIDGE_PREFS = "android_bridge";
    private static final String STORAGE_SHADOW_KEY = "web_storage_shadow_v1";
    private static final String LOCAL_STORAGE_MIGRATED_KEY = "local_assets_bootstrapped";
    private static final int REQUEST_PICK_FILE = 4101;
    private static final int REQUEST_SAVE_FILE = 4102;
    private static final int REQUEST_POST_NOTIFICATIONS = 4103;
    private static final int MAX_DOWNLOAD_BYTES = 12 * 1024 * 1024;

    private WebView webView;
    private View loadingOverlay;
    private ValueCallback<Uri[]> fileChooserCallback;
    private byte[] pendingSaveBytes;
    private String pendingSaveName;
    private String pendingSaveMime;
    private String pendingSaveRequestId;
    private volatile boolean pendingShadowMigration;
    private boolean showingLocalFailure;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        Window window = getWindow();
        window.setStatusBarColor(Color.rgb(11, 16, 21));
        window.setNavigationBarColor(Color.rgb(11, 16, 21));

        int background = Color.rgb(11, 16, 21);
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(background);

        webView = new WebView(this);
        webView.setBackgroundColor(background);
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        root.addView(webView, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
        ));

        LinearLayout loading = new LinearLayout(this);
        loading.setOrientation(LinearLayout.VERTICAL);
        loading.setGravity(Gravity.CENTER);
        loading.setBackgroundColor(background);
        ImageView logo = new ImageView(this);
        logo.setImageResource(R.mipmap.ic_launcher);
        logo.setScaleType(ImageView.ScaleType.FIT_CENTER);
        int logoSize = Math.round(92 * getResources().getDisplayMetrics().density);
        loading.addView(logo, new LinearLayout.LayoutParams(logoSize, logoSize));
        TextView loadingTitle = new TextView(this);
        loadingTitle.setText("Control Laboral");
        loadingTitle.setTextColor(Color.rgb(238, 244, 246));
        loadingTitle.setTextSize(25);
        loadingTitle.setTypeface(android.graphics.Typeface.DEFAULT, android.graphics.Typeface.BOLD);
        loadingTitle.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams titleParams = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
        );
        titleParams.topMargin = Math.round(18 * getResources().getDisplayMetrics().density);
        loading.addView(loadingTitle, titleParams);
        TextView loadingSubtitle = new TextView(this);
        loadingSubtitle.setText("JORNADAS · NÓMINAS");
        loadingSubtitle.setTextColor(Color.rgb(143, 164, 174));
        loadingSubtitle.setTextSize(11);
        loadingSubtitle.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams subtitleParams = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
        );
        subtitleParams.topMargin = Math.round(5 * getResources().getDisplayMetrics().density);
        loading.addView(loadingSubtitle, subtitleParams);
        ProgressBar progress = new ProgressBar(this);
        int spinnerSize = Math.round(38 * getResources().getDisplayMetrics().density);
        LinearLayout.LayoutParams progressParams = new LinearLayout.LayoutParams(spinnerSize, spinnerSize);
        progressParams.topMargin = Math.round(28 * getResources().getDisplayMetrics().density);
        loading.addView(progress, progressParams);
        root.addView(loading, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
        ));
        loadingOverlay = loading;

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setAllowContentAccess(true);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        // Internet solo se usa para la sincronización opcional con Supabase; los assets siguen siendo locales.
        settings.setGeolocationEnabled(false);
        settings.setMediaPlaybackRequiresUserGesture(true);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            settings.setSafeBrowsingEnabled(true);
        }

        WebViewAssetLoader assetLoader = new WebViewAssetLoader.Builder()
                .setDomain(LOCAL_HOST)
                .addPathHandler(LOCAL_PREFIX, new WebViewAssetLoader.AssetsPathHandler(this))
                .build();

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                Uri uri = Uri.parse(url);
                if (isLocalPage(uri)) {
                    if (!pendingShadowMigration) {
                        getSharedPreferences(BRIDGE_PREFS, MODE_PRIVATE).edit()
                                .putBoolean(LOCAL_STORAGE_MIGRATED_KEY, true).apply();
                    }
                    view.clearHistory();
                }
                if (loadingOverlay != null) loadingOverlay.setVisibility(View.GONE);
            }

            @Override
            public android.webkit.WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return assetLoader.shouldInterceptRequest(request.getUrl());
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, android.webkit.WebResourceError error) {
                if (!request.isForMainFrame()) return;
                android.util.Log.e("ControlLaboral", "No se pudieron cargar los archivos locales: " + error.getDescription());
                showLocalFailure(view);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (isLocalAsset(uri)) return false;
                openExternal(uri);
                return true;
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileChooserCallback != null) fileChooserCallback.onReceiveValue(null);
                fileChooserCallback = callback;
                Intent intent;
                try {
                    intent = params.createIntent();
                    intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    startActivityForResult(intent, REQUEST_PICK_FILE);
                    return true;
                } catch (ActivityNotFoundException error) {
                    fileChooserCallback = null;
                    Toast.makeText(MainActivity.this, "No hay selector de archivos disponible.", Toast.LENGTH_LONG).show();
                    return false;
                }
            }
        });

        webView.addJavascriptInterface(new AndroidBridge(), "AndroidBridge");
        setContentView(root);
        createNotificationChannel();
        SharedPreferences prefs = getSharedPreferences(BRIDGE_PREFS, MODE_PRIVATE);
        pendingShadowMigration = prefs.getBoolean("hosted_bootstrapped", false)
                && !prefs.getBoolean(LOCAL_STORAGE_MIGRATED_KEY, false);
        registerShortcuts();
        webView.loadUrl(pendingShadowMigration ? LOCAL_URL + "?nativeRestore=1" : localStartUrl());
    }

    private String localStartUrl() {
        String action = getIntent().getAction();
        if ("com.ivory37.controllaboral.SHORTCUT_EXTRAS".equals(action)) return LOCAL_URL + "?shortcut=extras#dashboard";
        if ("com.ivory37.controllaboral.SHORTCUT_CLOCK".equals(action)) return LOCAL_URL + "?shortcut=clock#dashboard";
        return LOCAL_URL;
    }

    private void registerShortcuts() {
        if (Build.VERSION.SDK_INT < 25) return;
        android.content.pm.ShortcutManager manager = getSystemService(android.content.pm.ShortcutManager.class);
        if (manager == null || manager.isRateLimitingActive()) return;
        android.content.pm.ShortcutInfo clock = shortcut("clock", "Fichar", "com.ivory37.controllaboral.SHORTCUT_CLOCK");
        android.content.pm.ShortcutInfo extras = shortcut("extras", "Añadir extra", "com.ivory37.controllaboral.SHORTCUT_EXTRAS");
        try { manager.setDynamicShortcuts(java.util.Arrays.asList(clock, extras)); }
        catch (IllegalStateException | IllegalArgumentException error) {
            android.util.Log.w("ControlLaboral", "No se pudieron registrar los accesos directos.", error);
        }
    }

    private android.content.pm.ShortcutInfo shortcut(String id, String label, String action) {
        return new android.content.pm.ShortcutInfo.Builder(this, id)
            .setShortLabel(label)
            .setIcon(android.graphics.drawable.Icon.createWithResource(this, R.mipmap.ic_launcher))
            .setIntent(new Intent(this, MainActivity.class).setAction(action))
            .build();
    }

    private boolean isLocalAsset(Uri uri) {
        return "https".equalsIgnoreCase(uri.getScheme())
                && LOCAL_HOST.equalsIgnoreCase(uri.getHost())
                && uri.getPath() != null
                && uri.getPath().startsWith(LOCAL_PREFIX);
    }

    private boolean isLocalPage(Uri uri) {
        return "https".equalsIgnoreCase(uri.getScheme())
                && LOCAL_HOST.equalsIgnoreCase(uri.getHost())
                && (uri.getPath() == null || uri.getPath().equals(LOCAL_PREFIX) || uri.getPath().equals(LOCAL_PREFIX + "index.html"));
    }

    private void showLocalFailure(WebView view) {
        if (showingLocalFailure) return;
        showingLocalFailure = true;
        String errorPage = "<!doctype html><html lang='es'><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'><title>Error de carga</title>"
                + "<body style='margin:0;background:#0b1015;color:#eef4f6;font:16px sans-serif;padding:32px'><h1>No se pudo abrir Control Laboral</h1>"
                + "<p>No se pudieron cargar los archivos instalados. Tus datos guardados se conservan.</p>"
                + "<button onclick='location.reload()' style='padding:12px 18px;border:0;border-radius:10px;background:#a6d94a;color:#14200e;font-weight:bold'>Reintentar</button></body></html>";
        view.loadDataWithBaseURL("https://" + LOCAL_HOST + "/", errorPage, "text/html", "UTF-8", null);
    }

    private void openExternal(Uri uri) {
        String scheme = uri.getScheme();
        if (!"https".equalsIgnoreCase(scheme) && !"http".equalsIgnoreCase(scheme)) return;
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, uri));
        } catch (ActivityNotFoundException error) {
            Toast.makeText(this, "No hay navegador disponible para abrir ese enlace.", Toast.LENGTH_LONG).show();
        }
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID,
                getString(R.string.notification_channel_name),
                NotificationManager.IMPORTANCE_DEFAULT
        );
        channel.setDescription(getString(R.string.notification_channel_description));
        NotificationManager manager = getSystemService(NotificationManager.class);
        if (manager != null) manager.createNotificationChannel(channel);
    }

    private boolean notificationsEnabled() {
        NotificationManager manager = getSystemService(NotificationManager.class);
        if (manager == null || !manager.areNotificationsEnabled()) return false;
        return Build.VERSION.SDK_INT < 33
                || checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED;
    }

    private String notificationState() {
        if (notificationsEnabled()) return "Activados";
        SharedPreferences prefs = getSharedPreferences("android_bridge", MODE_PRIVATE);
        return prefs.getBoolean("notification_requested", false) ? "Bloqueados" : "Sin activar";
    }

    private boolean exactRemindersEnabled() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return true;
        AlarmManager manager = getSystemService(AlarmManager.class);
        return manager != null && manager.canScheduleExactAlarms();
    }

    private String reminderTimingState() {
        return exactRemindersEnabled() ? "Puntuales" : "Aproximados";
    }

    private void requestExactReminderAccess() {
        if (exactRemindersEnabled()) {
            ReminderReceiver.schedule(this);
            Toast.makeText(this, "Los recordatorios se programarán a la hora configurada.", Toast.LENGTH_SHORT).show();
            refreshNotificationLabel();
            return;
        }
        try {
            Intent intent = new Intent(android.provider.Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,
                    Uri.parse("package:" + getPackageName()));
            startActivity(intent);
        } catch (ActivityNotFoundException error) {
            Toast.makeText(this, "Android no permite abrir este ajuste. Se usarán recordatorios aproximados.", Toast.LENGTH_LONG).show();
        }
    }

    private void refreshNotificationLabel() {
        if (webView == null) return;
        webView.evaluateJavascript(
                "if(window.__ivoryAndroidRefreshNotifications){window.__ivoryAndroidRefreshNotifications();}",
                null
        );
    }

    private void showNativeNotification(String title, String body) {
        if (!notificationsEnabled()) return;
        NotificationManager manager = getSystemService(NotificationManager.class);
        if (manager == null) return;

        Intent launch = new Intent(this, MainActivity.class);
        launch.setFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pendingIntent = PendingIntent.getActivity(
                this,
                0,
                launch,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        Notification.Builder builder = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? new Notification.Builder(this, CHANNEL_ID)
                : new Notification.Builder(this);
        builder.setSmallIcon(R.drawable.ic_notification)
                .setContentTitle(title == null || title.trim().isEmpty() ? getString(R.string.app_name) : title)
                .setContentText(body == null ? "" : body)
                .setContentIntent(pendingIntent)
                .setAutoCancel(true);
        manager.notify((int) (System.currentTimeMillis() & 0x7fffffff), builder.build());
    }

    private String safeFileName(String name) {
        String safe = name == null ? "archivo" : name.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_").trim();
        if (safe.isEmpty() || safe.equals(".") || safe.equals("..")) safe = "archivo";
        return safe.length() > 120 ? safe.substring(0, 120) : safe;
    }

    private String safeMimeType(String mime) {
        if (mime == null) return "application/octet-stream";
        String type = mime.split(";", 2)[0].trim().toLowerCase();
        return type.matches("[a-z0-9!#$&^_.+-]+/[a-z0-9!#$&^_.+-]+") ? type : "application/octet-stream";
    }

    private void promptForSave(byte[] bytes, String fileName, String mimeType, String requestId) {
        pendingSaveBytes = bytes;
        pendingSaveName = safeFileName(fileName);
        pendingSaveMime = safeMimeType(mimeType);
        pendingSaveRequestId = requestId;
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType(pendingSaveMime);
        intent.putExtra(Intent.EXTRA_TITLE, pendingSaveName);
        try {
            startActivityForResult(intent, REQUEST_SAVE_FILE);
        } catch (ActivityNotFoundException error) {
            pendingSaveBytes = null;
            notifySaveResult(false);
            Toast.makeText(this, "No se pudo abrir el selector para guardar.", Toast.LENGTH_LONG).show();
        }
    }

    private void notifySaveResult(boolean saved) {
        final String requestId = pendingSaveRequestId;
        pendingSaveRequestId = null;
        if (requestId == null || webView == null) return;
        String safeId = requestId.replaceAll("[^0-9]", "");
        String script = "if(window.__ivory37NativeSaveResult){window.__ivory37NativeSaveResult('" + safeId + "'," + (saved ? "true" : "false") + ");}";
        webView.post(() -> webView.evaluateJavascript(script, null));
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQUEST_PICK_FILE) {
            if (fileChooserCallback != null) {
                Uri[] results = resultCode == RESULT_OK && data != null
                        ? WebChromeClient.FileChooserParams.parseResult(resultCode, data)
                        : null;
                fileChooserCallback.onReceiveValue(results);
                fileChooserCallback = null;
            }
            return;
        }
        if (requestCode == REQUEST_SAVE_FILE) {
            byte[] bytes = pendingSaveBytes;
            pendingSaveBytes = null;
            if (resultCode != RESULT_OK || data == null || data.getData() == null || bytes == null) {
                notifySaveResult(false);
                return;
            }
            try (OutputStream out = getContentResolver().openOutputStream(data.getData())) {
                if (out == null) throw new IllegalStateException("No se pudo abrir el archivo");
                out.write(bytes);
                notifySaveResult(true);
                Toast.makeText(this, "Archivo guardado.", Toast.LENGTH_SHORT).show();
            } catch (Exception error) {
                notifySaveResult(false);
                Toast.makeText(this, "No se pudo guardar el archivo.", Toast.LENGTH_LONG).show();
            }
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQUEST_POST_NOTIFICATIONS) {
            getSharedPreferences("android_bridge", MODE_PRIVATE).edit().putBoolean("notification_requested", true).apply();
            Toast.makeText(this, notificationsEnabled() ? "Recordatorios activados." : "Permiso de notificaciones denegado.", Toast.LENGTH_LONG).show();
            refreshNotificationLabel();
        }
    }

    @Override
    protected void onPause() {
        if (webView != null) webView.onPause();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        ReminderReceiver.schedule(this);
        if (webView != null) {
            webView.onResume();
            refreshNotificationLabel();
        }
    }

    @Override
    public void onBackPressed() {
        if (webView == null) { super.onBackPressed(); return; }
        // La web cierra primero el formulario abierto y avisa si hay cambios sin guardar.
        webView.evaluateJavascript("window.IVORY37Back ? window.IVORY37Back() : false", handled -> {
            if ("true".equals(handled)) return;
            if (webView != null && webView.canGoBack()) webView.goBack();
            else super.onBackPressed();
        });
    }

    @Override
    protected void onDestroy() {
        if (fileChooserCallback != null) fileChooserCallback.onReceiveValue(null);
        if (webView != null) {
            webView.removeJavascriptInterface("AndroidBridge");
            webView.stopLoading();
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    public final class AndroidBridge {
        @JavascriptInterface
        public boolean configureReminders(String config) {
            try { ReminderReceiver.configure(MainActivity.this, config); return true; }
            catch (Exception error) { return false; }
        }
        @JavascriptInterface
        public String getNotificationState() {
            return notificationState();
        }

        @JavascriptInterface
        public String getReminderTimingState() {
            return reminderTimingState();
        }

        @JavascriptInterface
        public void requestExactReminderAccess() {
            runOnUiThread(MainActivity.this::requestExactReminderAccess);
        }

        @JavascriptInterface
        public void requestNotifications() {
            runOnUiThread(() -> {
                SharedPreferences prefs = getSharedPreferences("android_bridge", MODE_PRIVATE);
                prefs.edit().putBoolean("notification_requested", true).apply();
                if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                    requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, REQUEST_POST_NOTIFICATIONS);
                } else if (notificationsEnabled()) {
                    Toast.makeText(MainActivity.this, "Recordatorios activados.", Toast.LENGTH_SHORT).show();
                } else {
                    Toast.makeText(MainActivity.this, "Activa las notificaciones de Control Laboral en Ajustes de Android.", Toast.LENGTH_LONG).show();
                }
                refreshNotificationLabel();
            });
        }

        @JavascriptInterface
        public void showNotification(String title, String body) {
            runOnUiThread(() -> showNativeNotification(title, body));
        }

        @JavascriptInterface
        public void saveFile(String encoded, String fileName, String mimeType, String requestId) {
            if (encoded == null || encoded.length() > (MAX_DOWNLOAD_BYTES * 4L / 3L) + 16) {
                pendingSaveRequestId = requestId;
                notifySaveResult(false);
                runOnUiThread(() -> Toast.makeText(MainActivity.this, "El archivo es demasiado grande.", Toast.LENGTH_LONG).show());
                return;
            }
            final byte[] bytes;
            try {
                bytes = Base64.decode(encoded, Base64.DEFAULT);
            } catch (IllegalArgumentException error) {
                pendingSaveRequestId = requestId;
                notifySaveResult(false);
                runOnUiThread(() -> Toast.makeText(MainActivity.this, "No se pudo preparar el archivo.", Toast.LENGTH_LONG).show());
                return;
            }
            if (bytes.length > MAX_DOWNLOAD_BYTES) {
                pendingSaveRequestId = requestId;
                notifySaveResult(false);
                runOnUiThread(() -> Toast.makeText(MainActivity.this, "El archivo es demasiado grande.", Toast.LENGTH_LONG).show());
                return;
            }
            runOnUiThread(() -> promptForSave(bytes, fileName, mimeType, requestId));
        }

        @JavascriptInterface
        public String getLocalStorageSnapshot() {
            return getSharedPreferences(BRIDGE_PREFS, MODE_PRIVATE).getString(STORAGE_SHADOW_KEY, "{}");
        }

        @JavascriptInterface
        public boolean saveLocalStorage(String snapshot) {
            if (snapshot == null || snapshot.length() > MAX_DOWNLOAD_BYTES) return false;
            try {
                new org.json.JSONObject(snapshot);
                return getSharedPreferences(BRIDGE_PREFS, MODE_PRIVATE)
                        .edit().putString(STORAGE_SHADOW_KEY, snapshot).commit();
            } catch (Exception error) {
                return false;
            }
        }

        @JavascriptInterface
        public void completeLocalStorageMigration() {
            getSharedPreferences(BRIDGE_PREFS, MODE_PRIVATE).edit()
                    .putBoolean(LOCAL_STORAGE_MIGRATED_KEY, true).apply();
            pendingShadowMigration = false;
        }

        @JavascriptInterface
        public void printReport() {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT < 19 || webView == null) {
                    Toast.makeText(MainActivity.this, "La impresión no está disponible en este dispositivo.", Toast.LENGTH_LONG).show();
                    return;
                }
                android.print.PrintManager printManager = (android.print.PrintManager) getSystemService(Context.PRINT_SERVICE);
                if (printManager == null) return;
                printManager.print(
                        "Control Laboral",
                        webView.createPrintDocumentAdapter("Control Laboral"),
                        new android.print.PrintAttributes.Builder().build()
                );
            });
        }
    }
}
