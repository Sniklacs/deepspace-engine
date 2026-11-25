#!/usr/bin/env bash
# Build The Unbound release APK + AAB.
#
# Toolchain lives outside the repo (see DOWNLOADABLE-APP-CHECKPOINT.md):
#   JDK 21  ~/workspace/tools/android/jdk
#   SDK     ~/workspace/tools/android/sdk
# Signing material is vaulted in ~/workspace/.secure (location only is ever
# recorded; the password is read from its file here and passed via env —
# never committed, never echoed).
set -euo pipefail

export JAVA_HOME="${JAVA_HOME:-$HOME/workspace/tools/android/jdk}"
export ANDROID_HOME="${ANDROID_HOME:-$HOME/workspace/tools/android/sdk}"
export ANDROID_SDK_ROOT="$ANDROID_HOME"
# The Gradle wrapper resolves its user home from Java's user.home (the
# passwd entry), not $HOME — on this box those differ (root vs /home/hatch),
# which strands the pre-seeded Gradle distribution. Pin it explicitly.
# The seeded distribution + proxy properties live in $HOME/.gradle
# (see DOWNLOADABLE-APP-CHECKPOINT.md, toolchain notes).
export GRADLE_USER_HOME="${GRADLE_USER_HOME:-$HOME/.gradle}"

SECURE_DIR="$HOME/workspace/.secure"
export UNBOUND_KEYSTORE_PATH="$SECURE_DIR/the-unbound-release.keystore"
export UNBOUND_KEYSTORE_PASS="$(cat "$SECURE_DIR/the-unbound-keystore-password.txt")"
export UNBOUND_KEY_ALIAS="unbound"
export UNBOUND_KEY_PASS="$UNBOUND_KEYSTORE_PASS"

cd "$(dirname "$0")"
npx cap sync android
cd android

# --- Box-specific build route (proven Nov 22 2026; see checkpoint) -------
# This sandbox's netstack corrupts IPv4-mapped-IPv6 loopback connects
# (::ffff:127.0.0.1), which is every JVM's default — Gradle daemon and
# worker handshakes over 127.0.0.1 all died until every JVM was forced to
# real IPv4 sockets. JAVA_TOOL_OPTIONS reaches client + daemon + workers.
export JAVA_TOOL_OPTIONS='-Djava.net.preferIPv4Stack=true'
# Dependencies are pre-fetched into a local Maven repo (egress proxy resets
# Java-client tunnels), injected by ~/.gradle/init.d/local-repo.gradle;
# Gradle therefore runs --offline. The wrapper's daemon path is avoided:
# GradleMain is launched in-process from the pre-seeded distribution.
# On an ordinary machine, plain `./gradlew assembleRelease bundleRelease`
# with network access does the same job.
DIST="$GRADLE_USER_HOME/wrapper/dists/gradle-8.11.1-all/2qik7nd48slq1ooc2496ixf4i/gradle-8.11.1"
"$JAVA_HOME/bin/java" -Xmx1536m \
  -javaagent:"$DIST/lib/agents/gradle-instrumentation-agent-8.11.1.jar" \
  -Dorg.gradle.appname=gradle \
  -classpath "$DIST/lib/gradle-gradle-cli-main-8.11.1.jar" \
  org.gradle.launcher.GradleMain assembleRelease bundleRelease --no-daemon --offline

echo
echo "APK: android/app/build/outputs/apk/release/app-release.apk"
echo "AAB: android/app/build/outputs/bundle/release/app-release.aab"
