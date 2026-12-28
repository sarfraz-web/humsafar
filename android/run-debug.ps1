param([string]$Sdk="C:\Android",[string]$Serial)
$ErrorActionPreference="Stop"
$adb="$Sdk\platform-tools\adb.exe"
$apk="$PSScriptRoot\build\HumSafar-debug.apk"
if(!(Test-Path -LiteralPath $apk)){throw "Build the demo using build-debug.ps1 first."}
if((Invoke-RestMethod http://127.0.0.1:3000/api/health).service -ne 'humsafar-web' -or
   !(Invoke-RestMethod http://127.0.0.1:8000/api/v1/health/ready).checks.sqlite){
    throw "Start the HumSafar development servers with npm run dev."
}
$devices=@(& $adb devices | ForEach-Object {if($_ -match '^(\S+)\s+device$'){$Matches[1]}})
if(!$Serial -and $devices.Count -eq 1){$Serial=$devices[0]}
if(!$Serial -or $Serial -notin $devices){throw "Connect one authorized Android device or select a connected device with -Serial."}
function Invoke-DeviceCommand {
    & $adb -s $Serial @args
    if($LASTEXITCODE -ne 0){throw "ADB command failed."}
}
Invoke-DeviceCommand reverse tcp:3000 tcp:3000
Invoke-DeviceCommand install -r $apk
Invoke-DeviceCommand shell am start -W -n in.humsafar.carpool.dev/in.humsafar.carpool.MainActivity
