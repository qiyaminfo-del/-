package com.qiyam.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.view.View;
import android.widget.RemoteViews;
import java.text.NumberFormat;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * ويدجت «مهامي»: تعرض ما على المستخدم الآن كما تحسبه الصفحة الرئيسية في المنصة.
 * لمس أي مهمة يفتح شاشتها، ولمس الرأس يفتح المنصة.
 */
public class TasksWidgetProvider extends AppWidgetProvider {

    static final String EXTRA_PATH = "qiyam_path";

    private static final int[] ROWS = { R.id.row1, R.id.row2, R.id.row3, R.id.row4 };
    private static final int[] DOTS = { R.id.dot1, R.id.dot2, R.id.dot3, R.id.dot4 };
    private static final int[] TITLES = { R.id.title1, R.id.title2, R.id.title3, R.id.title4 };
    private static final int[] DETAILS = { R.id.detail1, R.id.detail2, R.id.detail3, R.id.detail4 };

    @Override
    public void onUpdate(Context ctx, AppWidgetManager mgr, int[] ids) {
        render(ctx, mgr, ids);
    }

    static void render(Context ctx, AppWidgetManager mgr, int[] ids) {
        String json = QiyamWidgetPlugin.prefs(ctx).getString(QiyamWidgetPlugin.KEY, null);
        for (int id : ids) {
            mgr.updateAppWidget(id, build(ctx, json));
        }
    }

    private static RemoteViews build(Context ctx, String json) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.widget_tasks);
        v.setOnClickPendingIntent(R.id.header, open(ctx, "/", 0));
        for (int row : ROWS) v.setViewVisibility(row, View.GONE);

        JSONObject snap = null;
        try {
            if (json != null) snap = new JSONObject(json);
        } catch (Exception ignored) {
            snap = null;
        }

        if (snap == null) {
            v.setTextViewText(R.id.subtitle, "قيم");
            v.setTextViewText(R.id.empty, "افتح «قيم» وسجّل دخولك لتظهر مهامك هنا");
            v.setViewVisibility(R.id.empty, View.VISIBLE);
            v.setViewVisibility(R.id.more, View.GONE);
            v.setViewVisibility(R.id.updated, View.GONE);
            v.setOnClickPendingIntent(R.id.empty, open(ctx, "/", 1));
            return v;
        }

        String circle = snap.optString("circle", "");
        String next = snap.optString("next", "");
        String sub = circle;
        if (!next.isEmpty()) sub = sub.isEmpty() ? "المجلس القادم: " + next : circle + " · " + next;
        v.setTextViewText(R.id.subtitle, sub.isEmpty() ? "قيم" : sub);

        JSONArray items = snap.optJSONArray("items");
        int n = items == null ? 0 : items.length();
        int shown = Math.min(n, ROWS.length);
        for (int i = 0; i < shown; i++) {
            JSONObject it = items.optJSONObject(i);
            if (it == null) continue;
            v.setViewVisibility(ROWS[i], View.VISIBLE);
            v.setTextViewText(TITLES[i], it.optString("title", ""));
            v.setTextViewText(DETAILS[i], it.optString("detail", ""));
            v.setImageViewResource(DOTS[i], dotFor(it.optString("tone", "neutral")));
            v.setOnClickPendingIntent(ROWS[i], open(ctx, it.optString("path", "/"), 10 + i));
        }

        if (n == 0) {
            v.setTextViewText(R.id.empty, "لا مهام عليك الآن، بارك الله فيك");
            v.setViewVisibility(R.id.empty, View.VISIBLE);
            v.setOnClickPendingIntent(R.id.empty, open(ctx, "/", 1));
        } else {
            v.setViewVisibility(R.id.empty, View.GONE);
        }

        if (n > shown) {
            v.setTextViewText(R.id.more, "و" + ar(n - shown) + " غيرها في التطبيق");
            v.setViewVisibility(R.id.more, View.VISIBLE);
            v.setOnClickPendingIntent(R.id.more, open(ctx, "/", 2));
        } else {
            v.setViewVisibility(R.id.more, View.GONE);
        }

        long at = snap.optLong("at", 0);
        v.setTextViewText(R.id.updated, at > 0 ? "آخر تحديث " + ago(at) : "");
        v.setViewVisibility(R.id.updated, at > 0 ? View.VISIBLE : View.GONE);
        return v;
    }

    private static int dotFor(String tone) {
        switch (tone) {
            case "bad":
                return R.drawable.widget_dot_bad;
            case "warn":
                return R.drawable.widget_dot_warn;
            case "good":
                return R.drawable.widget_dot_good;
            default:
                return R.drawable.widget_dot_neutral;
        }
    }

    /** يفتح التطبيق على مسار داخل المنصة (مسار نسبي فقط) */
    private static PendingIntent open(Context ctx, String path, int requestCode) {
        Intent i = new Intent(ctx, MainActivity.class);
        i.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        i.putExtra(EXTRA_PATH, path != null && path.startsWith("/") ? path : "/");
        return PendingIntent.getActivity(
            ctx,
            requestCode,
            i,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    private static String ar(long n) {
        return NumberFormat.getInstance(new Locale("ar", "EG")).format(n);
    }

    private static String ago(long at) {
        long min = Math.max(0, (System.currentTimeMillis() - at) / 60000);
        if (min < 1) return "الآن";
        if (min < 60) return "منذ " + ar(min) + " د";
        long h = min / 60;
        if (h < 24) return "منذ " + ar(h) + " س";
        return "منذ " + ar(h / 24) + " يوم";
    }
}
