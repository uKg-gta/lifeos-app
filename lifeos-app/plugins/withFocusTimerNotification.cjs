/* eslint-disable @typescript-eslint/no-require-imports -- Expo loads config plugins as CommonJS */
const { mkdirSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const {
  withAndroidManifest,
  withDangerousMod,
  withMainApplication,
} = require('@expo/config-plugins');

function buildFocusTimerNotificationHelperKt(packageName) {
  return `package ${packageName}

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.modules.core.DeviceEventManagerModule
import org.json.JSONArray
import org.json.JSONObject
import java.lang.ref.WeakReference
import kotlin.math.max
import kotlin.math.roundToInt

data class FocusTimerNativeState(
  val running: Boolean,
  val paused: Boolean,
  val mode: String,
  val duration: Int,
  val remaining: Int,
  val startedAt: Long,
  val label: String,
)

object FocusTimerNotificationHelper {
  const val ONGOING_CHANNEL_ID = "lifeos-focus-ongoing"
  const val RECORDED_CHANNEL_ID = "lifeos-reminders"
  const val ONGOING_NOTIFICATION_ID = 4201
  const val RECORDED_NOTIFICATION_ID = 4202
  private const val PREFS_NAME = "lifeos_focus_timer_notification"
  private const val KEY_STATE = "active_state"
  private const val KEY_PENDING_ACTIONS = "pending_actions"

  const val ACTION_PAUSE = "${packageName}.FOCUS_TIMER_PAUSE"
  const val ACTION_RESUME = "${packageName}.FOCUS_TIMER_RESUME"
  const val ACTION_FINISH = "${packageName}.FOCUS_TIMER_FINISH"

  @Volatile
  private var reactContextRef: WeakReference<ReactApplicationContext>? = null

  fun attachReactContext(context: ReactApplicationContext) {
    reactContextRef = WeakReference(context)
  }

  private fun prefs(context: Context) =
    context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

  fun hasNotificationPermission(context: Context): Boolean {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      val granted =
        ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) ==
          PackageManager.PERMISSION_GRANTED
      if (!granted) return false
    }
    return NotificationManagerCompat.from(context).areNotificationsEnabled()
  }

  private fun ensureOngoingChannel(context: Context) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
    if (manager.getNotificationChannel(ONGOING_CHANNEL_ID) == null) {
      val channel = NotificationChannel(
        ONGOING_CHANNEL_ID,
        "Active focus timer",
        NotificationManager.IMPORTANCE_LOW,
      ).apply {
        description = "Shows your running or paused study timer with Pause and Finish controls."
        setShowBadge(false)
        enableVibration(false)
        setSound(null, null)
      }
      manager.createNotificationChannel(channel)
    }
  }

  private fun ensureRecordedChannel(context: Context) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
    if (manager.getNotificationChannel(RECORDED_CHANNEL_ID) == null) {
      val channel = NotificationChannel(
        RECORDED_CHANNEL_ID,
        "LifeOS reminders",
        NotificationManager.IMPORTANCE_HIGH,
      )
      manager.createNotificationChannel(channel)
    }
  }

  fun saveState(context: Context, state: FocusTimerNativeState) {
    val json = JSONObject().apply {
      put("running", state.running)
      put("paused", state.paused)
      put("mode", state.mode)
      put("duration", state.duration)
      put("remaining", state.remaining)
      put("startedAt", state.startedAt)
      put("label", state.label)
    }
    prefs(context).edit().putString(KEY_STATE, json.toString()).apply()
  }

  fun readState(context: Context): FocusTimerNativeState? {
    val raw = prefs(context).getString(KEY_STATE, null) ?: return null
    return try {
      val json = JSONObject(raw)
      FocusTimerNativeState(
        running = json.optBoolean("running", false),
        paused = json.optBoolean("paused", false),
        mode = json.optString("mode", "countdown"),
        duration = json.optInt("duration", 1500),
        remaining = json.optInt("remaining", 0),
        startedAt = json.optLong("startedAt", 0L),
        label = json.optString("label", ""),
      )
    } catch (_: Exception) {
      null
    }
  }

  fun clearState(context: Context) {
    prefs(context).edit().remove(KEY_STATE).apply()
  }

  fun appendPendingAction(context: Context, type: String, timestamp: Long) {
    val shared = prefs(context)
    val existing = shared.getString(KEY_PENDING_ACTIONS, null)
    val array = try {
      if (existing != null) JSONArray(existing) else JSONArray()
    } catch (_: Exception) {
      JSONArray()
    }
    array.put(
      JSONObject().apply {
        put("type", type)
        put("timestamp", timestamp)
      },
    )
    shared.edit().putString(KEY_PENDING_ACTIONS, array.toString()).apply()
  }

  fun consumePendingActions(context: Context): String {
    val shared = prefs(context)
    val raw = shared.getString(KEY_PENDING_ACTIONS, "[]") ?: "[]"
    shared.edit().remove(KEY_PENDING_ACTIONS).apply()
    return raw
  }

  fun emitActionToJsIfActive(type: String, timestamp: Long) {
    val reactContext = reactContextRef?.get() ?: return
    if (!reactContext.hasActiveReactInstance()) return
    try {
      val payload = Arguments.createMap().apply {
        putString("type", type)
        putDouble("timestamp", timestamp.toDouble())
      }
      reactContext
        .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
        .emit("FocusTimerNotificationAction", payload)
    } catch (_: Exception) {
      // JS will drain pending actions from SharedPreferences on next start/resume.
    }
  }

  private fun formatSeconds(totalSeconds: Int): String {
    val safe = max(0, totalSeconds)
    val hours = safe / 3600
    val mins = (safe % 3600) / 60
    val secs = safe % 60
    return if (hours > 0) {
      String.format("%d:%02d:%02d", hours, mins, secs)
    } else {
      String.format("%02d:%02d", mins, secs)
    }
  }

  private fun actionPendingIntent(context: Context, action: String, requestCode: Int): PendingIntent {
    val intent = Intent(context, FocusTimerActionReceiver::class.java).apply {
      this.action = action
    }
    val flags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    return PendingIntent.getBroadcast(context, requestCode, intent, flags)
  }

  private fun launchContentIntent(context: Context): PendingIntent? {
    val launchIntent = context.packageManager.getLaunchIntentForPackage(context.packageName) ?: return null
    launchIntent.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
    val flags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    return PendingIntent.getActivity(context, 4200, launchIntent, flags)
  }

  fun showOrUpdate(context: Context, state: FocusTimerNativeState) {
    if (!(state.running || state.paused)) {
      cancel(context)
      return
    }
    saveState(context, state)
    if (!hasNotificationPermission(context)) return
    ensureOngoingChannel(context)

    val title = when {
      state.label.isNotBlank() -> "Focus · \${state.label}"
      state.mode == "countdown" -> "Study timer"
      else -> "Study stopwatch"
    }

    val builder = NotificationCompat.Builder(context, ONGOING_CHANNEL_ID)
      .setSmallIcon(context.applicationInfo.icon)
      .setContentTitle(title)
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setSilent(true)
      .setPriority(NotificationCompat.PRIORITY_LOW)
      .setCategory(NotificationCompat.CATEGORY_PROGRESS)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)

    launchContentIntent(context)?.let { builder.setContentIntent(it) }

    if (state.running && state.startedAt > 0L) {
      builder.setShowWhen(true)
      builder.setUsesChronometer(true)
      if (state.mode == "countdown") {
        val endTimeMs = state.startedAt + max(0, state.remaining) * 1000L
        builder.setWhen(endTimeMs)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
          builder.setChronometerCountDown(true)
        }
        builder.setContentText("Countdown running")
      } else {
        val baseTimeMs = state.startedAt - max(0, state.remaining) * 1000L
        builder.setWhen(baseTimeMs)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
          builder.setChronometerCountDown(false)
        }
        builder.setContentText("Stopwatch running")
      }
      builder.addAction(0, "Pause", actionPendingIntent(context, ACTION_PAUSE, 4211))
    } else {
      builder.setUsesChronometer(false)
      builder.setShowWhen(false)
      val suffix = if (state.mode == "countdown") "left" else "elapsed"
      builder.setContentText("Paused · \${formatSeconds(state.remaining)} $suffix")
      builder.addAction(0, "Resume", actionPendingIntent(context, ACTION_RESUME, 4212))
    }

    builder.addAction(0, "Finish", actionPendingIntent(context, ACTION_FINISH, 4213))

    try {
      NotificationManagerCompat.from(context).notify(ONGOING_NOTIFICATION_ID, builder.build())
    } catch (_: SecurityException) {
      // Permission revoked between check and notify.
    }
  }

  fun showRecordedConfirmation(context: Context, state: FocusTimerNativeState, finishedAt: Long) {
    if (!hasNotificationPermission(context)) return
    ensureRecordedChannel(context)
    val elapsed = if (state.running && state.startedAt > 0L) {
      max(0L, (finishedAt - state.startedAt) / 1000L).toInt()
    } else {
      0
    }
    val sessionSeconds = if (state.mode == "countdown") {
      max(0, state.duration - state.remaining + elapsed)
    } else {
      state.remaining + elapsed
    }
    val minutes = max(1, (sessionSeconds / 60.0).roundToInt())
    val detail = if (state.label.isNotBlank()) " · \${state.label}" else ""

    val builder = NotificationCompat.Builder(context, RECORDED_CHANNEL_ID)
      .setSmallIcon(context.applicationInfo.icon)
      .setContentTitle("Study session recorded")
      .setContentText("\${minutes}m logged\${detail}.")
      .setAutoCancel(true)
      .setPriority(NotificationCompat.PRIORITY_DEFAULT)

    launchContentIntent(context)?.let { builder.setContentIntent(it) }

    try {
      NotificationManagerCompat.from(context).notify(RECORDED_NOTIFICATION_ID, builder.build())
    } catch (_: SecurityException) {
      // Ignore if notification permission is missing.
    }
  }

  fun cancel(context: Context) {
    clearState(context)
    NotificationManagerCompat.from(context).cancel(ONGOING_NOTIFICATION_ID)
  }
}
`;
}

function buildFocusTimerActionReceiverKt(packageName) {
  return `package ${packageName}

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import kotlin.math.max

class FocusTimerActionReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val action = intent.action ?: return
    val state = FocusTimerNotificationHelper.readState(context) ?: return
    val now = System.currentTimeMillis()

    when (action) {
      FocusTimerNotificationHelper.ACTION_PAUSE -> {
        if (!state.running || state.startedAt <= 0L) return
        val elapsed = max(0L, (now - state.startedAt) / 1000L).toInt()
        val nextRemaining = if (state.mode == "countdown") {
          max(0, state.remaining - elapsed)
        } else {
          state.remaining + elapsed
        }
        val pausedState = state.copy(
          running = false,
          paused = true,
          remaining = nextRemaining,
          startedAt = 0L,
        )
        FocusTimerNotificationHelper.showOrUpdate(context, pausedState)
        FocusTimerNotificationHelper.appendPendingAction(context, "pause", now)
        FocusTimerNotificationHelper.emitActionToJsIfActive("pause", now)
      }

      FocusTimerNotificationHelper.ACTION_RESUME -> {
        if (state.running || !state.paused) return
        val resumedState = state.copy(
          running = true,
          paused = false,
          startedAt = now,
        )
        FocusTimerNotificationHelper.showOrUpdate(context, resumedState)
        FocusTimerNotificationHelper.appendPendingAction(context, "resume", now)
        FocusTimerNotificationHelper.emitActionToJsIfActive("resume", now)
      }

      FocusTimerNotificationHelper.ACTION_FINISH -> {
        if (!(state.running || state.paused)) return
        FocusTimerNotificationHelper.cancel(context)
        FocusTimerNotificationHelper.showRecordedConfirmation(context, state, now)
        FocusTimerNotificationHelper.appendPendingAction(context, "finish", now)
        FocusTimerNotificationHelper.emitActionToJsIfActive("finish", now)
      }
    }
  }
}
`;
}

function buildFocusTimerNotificationModuleKt(packageName) {
  return `package ${packageName}

import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableMap

class FocusTimerNotificationModule(reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  init {
    FocusTimerNotificationHelper.attachReactContext(reactContext)
  }

  override fun getName(): String = "FocusTimerNotification"

  @ReactMethod
  fun addListener(eventName: String) {
    // Required for NativeEventEmitter compatibility.
  }

  @ReactMethod
  fun removeListeners(count: Int) {
    // Required for NativeEventEmitter compatibility.
  }

  @ReactMethod
  fun syncTimer(payload: ReadableMap) {
    FocusTimerNotificationHelper.attachReactContext(reactApplicationContext)
    val state = FocusTimerNativeState(
      running = payload.hasKey("running") && payload.getBoolean("running"),
      paused = payload.hasKey("paused") && payload.getBoolean("paused"),
      mode = if (payload.hasKey("mode")) payload.getString("mode") ?: "countdown" else "countdown",
      duration = if (payload.hasKey("duration")) payload.getInt("duration") else 1500,
      remaining = if (payload.hasKey("remaining")) payload.getInt("remaining") else 0,
      startedAt = if (payload.hasKey("startedAt") && !payload.isNull("startedAt")) {
        payload.getDouble("startedAt").toLong()
      } else {
        0L
      },
      label = if (payload.hasKey("label")) payload.getString("label") ?: "" else "",
    )
    FocusTimerNotificationHelper.showOrUpdate(reactApplicationContext, state)
  }

  @ReactMethod
  fun dismiss() {
    FocusTimerNotificationHelper.cancel(reactApplicationContext)
  }

  @ReactMethod
  fun consumePendingActions(promise: Promise) {
    FocusTimerNotificationHelper.attachReactContext(reactApplicationContext)
    promise.resolve(FocusTimerNotificationHelper.consumePendingActions(reactApplicationContext))
  }
}
`;
}

function buildFocusTimerNotificationPackageKt(packageName) {
  return `package ${packageName}

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.uimanager.ViewManager

class FocusTimerNotificationPackage : ReactPackage {
  override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> =
    listOf(FocusTimerNotificationModule(reactContext))

  override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> =
    emptyList()
}
`;
}

function withFocusTimerNotification(config) {
  config = withAndroidManifest(config, (mod) => {
    const application = mod.modResults.manifest.application?.[0];
    if (application) {
      const receivers = (application.receiver ??= []);
      const receiverName = '.FocusTimerActionReceiver';
      if (!receivers.some((item) => item.$?.['android:name'] === receiverName)) {
        receivers.push({
          $: {
            'android:name': receiverName,
            'android:exported': 'false',
          },
        });
      }
    }
    return mod;
  });

  config = withDangerousMod(config, [
    'android',
    async (mod) => {
      const projectRoot = mod.modRequest.platformProjectRoot;
      const packageName = mod.android?.package ?? 'com.lifeos.personal';
      const javaDir = join(projectRoot, 'app', 'src', 'main', 'java', ...packageName.split('.'));
      mkdirSync(javaDir, { recursive: true });
      writeFileSync(
        join(javaDir, 'FocusTimerNotificationHelper.kt'),
        buildFocusTimerNotificationHelperKt(packageName),
        'utf8',
      );
      writeFileSync(
        join(javaDir, 'FocusTimerActionReceiver.kt'),
        buildFocusTimerActionReceiverKt(packageName),
        'utf8',
      );
      writeFileSync(
        join(javaDir, 'FocusTimerNotificationModule.kt'),
        buildFocusTimerNotificationModuleKt(packageName),
        'utf8',
      );
      writeFileSync(
        join(javaDir, 'FocusTimerNotificationPackage.kt'),
        buildFocusTimerNotificationPackageKt(packageName),
        'utf8',
      );
      return mod;
    },
  ]);

  config = withMainApplication(config, (mod) => {
    const contents = mod.modResults.contents;
    if (!contents.includes('FocusTimerNotificationPackage()')) {
      const anchor = 'PackageList(this).packages.apply {';
      if (contents.includes(anchor)) {
        mod.modResults.contents = contents.replace(
          anchor,
          `${anchor}\n          add(FocusTimerNotificationPackage())`,
        );
      }
    }
    return mod;
  });

  return config;
}

module.exports = withFocusTimerNotification;
