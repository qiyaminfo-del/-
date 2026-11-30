package com.qiyam.app;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    /** الموقع الحي الذي يفتحه التطبيق (نفس server.url في capacitor.config.json) */
    static final String SITE = "https://qiyaminfo.vercel.app";

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(QiyamWidgetPlugin.class);
        super.onCreate(savedInstanceState);

        // زر الرجوع: يرجع داخل المنصة أولًا، ولا يغلق التطبيق إلا من أول صفحة
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView web = getBridge() != null ? getBridge().getWebView() : null;
                if (web != null && web.canGoBack()) {
                    web.goBack();
                } else {
                    setEnabled(false);
                    getOnBackPressedDispatcher().onBackPressed();
                }
            }
        });

        openPathFrom(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        openPathFrom(intent);
    }

    @Override
    public void onResume() {
        super.onResume();
        // كل مرة يعود فيها المستخدم للتطبيق تتحدث الويدجت مما تعرضه المنصة
        QiyamWidgetPlugin.refreshAll(this);
    }

    /** لمس مهمة في الويدجت يفتح شاشتها مباشرة */
    private void openPathFrom(Intent intent) {
        if (intent == null) return;
        String path = intent.getStringExtra(TasksWidgetProvider.EXTRA_PATH);
        if (path == null || !path.startsWith("/") || path.startsWith("//")) return;
        intent.removeExtra(TasksWidgetProvider.EXTRA_PATH);
        final String url = Uri.parse(SITE + path).toString();
        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().post(() -> getBridge().getWebView().loadUrl(url));
        }
    }
}
