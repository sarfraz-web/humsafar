param([string]$Sdk="C:\Android",[string]$Jdk="$HOME\.jdks\temurin-21")
$ErrorActionPreference="Stop"
$env:JAVA_HOME=$Jdk
$env:PATH="$Jdk\bin;$env:PATH"
$bt="$Sdk\build-tools\36.0.0"
$platform="$Sdk\platforms\android-36\android.jar"
$root="$PSScriptRoot\app\src"
$out="$PSScriptRoot\build"
$work=Join-Path $out ([guid]::NewGuid().ToString("N"))
$apk="$out\HumSafar-debug.apk"
function Invoke-BuildTool([string]$exe) {
    & $exe @args
    if ($LASTEXITCODE -ne 0) {throw "$exe exited with $LASTEXITCODE"}
}
New-Item -ItemType Directory -Force "$work\classes","$work\dex"|Out-Null
[xml]$manifest=Get-Content "$root\main\AndroidManifest.xml" -Raw
[xml]$debug=Get-Content "$root\debug\AndroidManifest.xml" -Raw
$ns="http://schemas.android.com/apk/res/android"
$app=$manifest.manifest.application
$manifest.manifest.SetAttribute("package","in.humsafar.carpool.dev")
foreach($name in "label","networkSecurityConfig"){
 $null=$app.SetAttribute($name,$ns,$debug.manifest.application.GetAttribute($name,$ns))
}
$null=$app.SetAttribute("debuggable",$ns,"true")
$null=$app.activity.SetAttribute("name",$ns,"in.humsafar.carpool.MainActivity")
$manifest.Save("$work\AndroidManifest.xml")
foreach($variant in "main","debug"){
 Invoke-BuildTool "$bt\aapt2.exe" compile --dir "$root\$variant\res" -o "$work\$variant.zip"
}
Invoke-BuildTool "$bt\aapt2.exe" link -o "$work\base.apk" -I $platform --manifest "$work\AndroidManifest.xml" --min-sdk-version 26 --target-sdk-version 35 --version-code 1 --version-name 0.1.0 "$work\main.zip" -R "$work\debug.zip" --auto-add-overlay
'package in.humsafar.carpool; final class BuildConfig { static final String ORIGIN="http://127.0.0.1:3000"; }' |Set-Content "$work\BuildConfig.java" -Encoding ascii
$sources=(Get-ChildItem "$root\main\java" -Recurse -Filter *.java).FullName
Invoke-BuildTool "$Jdk\bin\javac.exe" -source 8 -target 8 -bootclasspath "$bt\core-lambda-stubs.jar;$platform" -d "$work\classes" "$work\BuildConfig.java" $sources
Invoke-BuildTool "$Jdk\bin\jar.exe" cf "$work\app.jar" -C "$work\classes" .
Invoke-BuildTool "$bt\d8.bat" --debug --lib $platform --min-api 26 --output "$work\dex" "$work\app.jar"
Invoke-BuildTool "$Jdk\bin\jar.exe" uf "$work\base.apk" -C "$work\dex" classes.dex
Invoke-BuildTool "$bt\zipalign.exe" -p 4 "$work\base.apk" "$work\aligned.apk"
$key="$out\debug.keystore"
if(!(Test-Path $key)){
 Invoke-BuildTool "$Jdk\bin\keytool.exe" -genkeypair -keystore $key -storepass android -keypass android -alias androiddebugkey -dname "CN=Android Debug,O=Android,C=US" -keyalg RSA -keysize 2048 -validity 10000
}
Invoke-BuildTool "$bt\apksigner.bat" sign --ks $key --ks-pass pass:android --out "$work\signed.apk" "$work\aligned.apk"
Invoke-BuildTool "$bt\apksigner.bat" verify --verbose "$work\signed.apk"
Invoke-BuildTool "$bt\zipalign.exe" -c 4 "$work\signed.apk"
Copy-Item -LiteralPath "$work\signed.apk" -Destination $apk -Force
Get-FileHash $apk|Format-List
