#!/bin/sh
set -eu
cd "$(dirname "$0")"
test "$(id -u)" = 0
test -r /opt/Tanki-Era/Server/Runtime/build/libs/server.jar
install -d -o root -g root -m 0755 /usr/local/libexec/tanki-era/profiles
install -o root -g root -m 0644 ../.build/ProfileExport.class /usr/local/libexec/tanki-era/profiles/
install -o root -g root -m 0644 tanki-era-profiles.service tanki-era-profiles.timer /etc/systemd/system/
systemctl daemon-reload
systemctl start tanki-era-profiles.service
systemctl enable --now tanki-era-profiles.timer
systemctl list-timers tanki-era-profiles.timer --no-pager
