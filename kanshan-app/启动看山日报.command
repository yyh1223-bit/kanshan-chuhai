#!/bin/zsh -l
cd -- "${0:A:h}" || exit 1
./start.sh
result=$?
if (( result != 0 )); then
  printf '\n%s\n' '启动失败，请查看上方提示。按回车关闭。'
  read -r
fi
exit "$result"
