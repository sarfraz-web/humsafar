package in.humsafar.carpool;

import android.app.Activity;
import android.Manifest;
import android.content.pm.PackageManager;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.os.Bundle;
import android.view.View;
import android.webkit.*;
import android.widget.*;

public final class MainActivity extends Activity {
    private WebView web;
    private Button retry;
    private static final int PHOTO = 12;
    private ValueCallback<android.net.Uri[]> selection;

    private boolean trustedPage() {
        return web.getUrl() != null &&
            Navigation.target(BuildConfig.ORIGIN, web.getUrl()) == Navigation.Target.APP;
    }

    @Override protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code,result,data);
        if (code != PHOTO || selection == null) return;
        android.net.Uri uri = result == RESULT_OK && data != null ? data.getData() : null;
        boolean safe = trustedPage() && uri != null && "content".equals(uri.getScheme());
        selection.onReceiveValue(safe ? new android.net.Uri[]{uri} : null);
        selection = null;
    }
    private static final int NEARBY = 11;
    private GeolocationPermissions.Callback pending;
    private String requestingOrigin;

    private void locationResult(boolean granted) {
        if (pending != null) {
            boolean sameSite = web.getUrl() != null &&
                Navigation.target(BuildConfig.ORIGIN, web.getUrl()) == Navigation.Target.APP;
            pending.invoke(requestingOrigin, granted && sameSite, false);
            requestingOrigin = null;
            pending = null;
        }
    }

    @Override public void onRequestPermissionsResult(int request, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(request, permissions, results);
        if (request == NEARBY) {
            locationResult(checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED);
        }
    }

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        FrameLayout root = new FrameLayout(this);
        root.setOnApplyWindowInsetsListener((v,i) -> {
            v.setPadding(i.getSystemWindowInsetLeft(), i.getSystemWindowInsetTop(),
                         i.getSystemWindowInsetRight(), i.getSystemWindowInsetBottom());
            return i.consumeSystemWindowInsets();
        });
        web = new WebView(this);
        root.addView(web);
        retry = new Button(this);
        retry.setText("Reconnect to HumSafar");
        retry.setVisibility(View.GONE);
        retry.setOnClickListener(v -> {
            retry.setVisibility(View.GONE);
            web.loadUrl(BuildConfig.ORIGIN + "/");
        });
        root.addView(retry, new FrameLayout.LayoutParams(-1,-2,android.view.Gravity.CENTER));
        setContentView(root);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setGeolocationEnabled(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web,false);
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view,
                ValueCallback<android.net.Uri[]> callback, FileChooserParams params) {
                if (!trustedPage() || selection != null) return false;
                selection = callback;
                Intent pick = new Intent(Intent.ACTION_OPEN_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE).setType("image/*");
                try { startActivityForResult(pick,PHOTO); }
                catch (ActivityNotFoundException e) {
                    selection = null;
                    callback.onReceiveValue(null);
                }
                return true;
            }
            @Override public void onGeolocationPermissionsShowPrompt(
                String origin, GeolocationPermissions.Callback callback) {
                if (pending != null || origin == null ||
                    Navigation.target(BuildConfig.ORIGIN, origin) != Navigation.Target.APP) {
                    callback.invoke(origin, false, false);
                    return;
                }
                requestingOrigin = origin;
                pending = callback;
                String permission = Manifest.permission.ACCESS_COARSE_LOCATION;
                if (checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED) {
                    locationResult(true);
                } else {
                    requestPermissions(new String[]{permission, Manifest.permission.ACCESS_FINE_LOCATION}, NEARBY);
                }
            }
            @Override public void onGeolocationPermissionsHidePrompt() {
                locationResult(false);
            }
        });
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (!request.isForMainFrame()) return false;
                if ("tel:112".equals(request.getUrl().toString()) && request.hasGesture()) {
                    try { startActivity(new Intent(Intent.ACTION_DIAL,request.getUrl())); }
                    catch (ActivityNotFoundException e) {
                        Toast.makeText(MainActivity.this,"No dialler available",Toast.LENGTH_SHORT).show();
                    }
                    return true;
                }
                Navigation.Target target = Navigation.target(BuildConfig.ORIGIN,request.getUrl().toString());
                if (target == Navigation.Target.APP) return false;
                if (target == Navigation.Target.EXTERNAL && request.hasGesture()) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW,request.getUrl())); }
                    catch (ActivityNotFoundException e) {
                        Toast.makeText(MainActivity.this,"No browser available",Toast.LENGTH_SHORT).show();
                    }
                }
                return true;
            }
            @Override public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) retry.setVisibility(View.VISIBLE);
            }
            @Override public void onPageFinished(WebView view,String url) {
                CookieManager.getInstance().flush();
            }
        });
        web.loadUrl(BuildConfig.ORIGIN + "/");
    }
    @Override public void onBackPressed() {
        if (web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }
    @Override protected void onDestroy() {
        locationResult(false);
        if (selection != null) selection.onReceiveValue(null);
        web.destroy();
        super.onDestroy();
    }
}
