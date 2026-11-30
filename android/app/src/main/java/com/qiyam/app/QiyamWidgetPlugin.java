package com.qiyam.app;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * الجسر من المنصة إلى ويدجت الشاشة الرئيسية.
 * المنصة ترسل «لقطة» جاهزة للعرض (عناوين المهام فقط)، ولا يُخزَّن هنا أي رمز دخول أو كلمة مرور.
 */
@CapacitorPlugin(name = "QiyamWidget")
public class QiyamWidgetPlugin extends Plugin {

    static final String PREFS = "qiyam_widget";
    static final String KEY = "snapshot";
    private static final int MAX_JSON = 32 * 1024;

    @PluginMethod
    public void update(PluginCall call) {
        String json = call.getString("json");
        if (json == null || json.length() > MAX_JSON) {
            call.reject("لقطة غير صالحة");
            return;
        }
        prefs(getContext()).edit().putString(KEY, json).apply();
        refreshAll(getContext());
        call.resolve();
    }

    @PluginMethod
    public void clear(PluginCall call) {
        prefs(getContext()).edit().remove(KEY).apply();
        refreshAll(getContext());
        call.resolve();
    }

    static SharedPreferences prefs(Context ctx) {
        return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    /** يعيد رسم كل نسخ الويدجت الموضوعة على الشاشة */
    static void refreshAll(Context ctx) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(ctx);
        int[] ids = mgr.getAppWidgetIds(new ComponentName(ctx, TasksWidgetProvider.class));
        if (ids.length == 0) return;
        TasksWidgetProvider.render(ctx, mgr, ids);
    }
}
