param(
  [string]$ConfigPath = ".\ftp-config.json"
)

$ErrorActionPreference = "Stop"

function Convert-ToPlainText {
  param([securestring]$SecureValue)

  $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($SecureValue)
  try {
    [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr)
  } finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
  }
}

function Join-FtpPath {
  param(
    [string]$Left,
    [string]$Right
  )

  $cleanLeft = $Left.TrimEnd("/")
  $cleanRight = $Right.TrimStart("/").Replace("\", "/")
  if ($cleanLeft -eq "") {
    return "/$cleanRight"
  }
  return "$cleanLeft/$cleanRight"
}

function New-FtpRequest {
  param(
    [string]$Uri,
    [string]$Method
  )

  $request = [System.Net.FtpWebRequest]::Create($Uri)
  $request.Method = $Method
  $request.Credentials = $script:Credentials
  $request.UseBinary = $true
  $request.UsePassive = $true
  $request.KeepAlive = $false
  return $request
}

function New-RemoteDirectory {
  param([string]$RemoteDirectory)

  $parts = $RemoteDirectory.Trim("/").Split("/", [System.StringSplitOptions]::RemoveEmptyEntries)
  $current = ""

  foreach ($part in $parts) {
    $current = Join-FtpPath $current $part
    $uri = "ftp://$($script:Config.host):$($script:Config.port)$current"
    try {
      $request = New-FtpRequest -Uri $uri -Method ([System.Net.WebRequestMethods+Ftp]::MakeDirectory)
      $response = $request.GetResponse()
      $response.Close()
    } catch {
      # FTP servers usually return an error when the folder already exists.
    }
  }
}

function Send-FtpFile {
  param(
    [string]$LocalPath,
    [string]$RemotePath
  )

  $remoteDirectory = Split-Path $RemotePath -Parent
  $remoteDirectory = $remoteDirectory.Replace("\", "/")
  if ($remoteDirectory) {
    New-RemoteDirectory -RemoteDirectory $remoteDirectory
  }

  $uri = "ftp://$($script:Config.host):$($script:Config.port)$RemotePath"
  $request = New-FtpRequest -Uri $uri -Method ([System.Net.WebRequestMethods+Ftp]::UploadFile)
  $bytes = [System.IO.File]::ReadAllBytes($LocalPath)
  $request.ContentLength = $bytes.Length

  $stream = $request.GetRequestStream()
  try {
    $stream.Write($bytes, 0, $bytes.Length)
  } finally {
    $stream.Close()
  }

  $response = $request.GetResponse()
  $response.Close()
  Write-Host "Subido: $RemotePath"
}

if (-not (Test-Path -LiteralPath $ConfigPath)) {
  throw "No existe $ConfigPath"
}

$script:Config = Get-Content -Raw -LiteralPath $ConfigPath | ConvertFrom-Json
$securePassword = Read-Host "FTP password para $($script:Config.username)" -AsSecureString
$plainPassword = Convert-ToPlainText $securePassword
$script:Credentials = [System.Net.NetworkCredential]::new($script:Config.username, $plainPassword)

$publishFiles = @(
  "index.html",
  "styles.css",
  "app.js",
  "streaming-provider.js",
  "personal-catalog.json",
  "personal-catalog.example.json",
  "personal-catalog.local.example.json",
  "manifest.webmanifest",
  "service-worker.js",
  "privacy.html",
  "terms.html",
  "contact.html",
  "robots.txt",
  "sitemap.xml",
  "ads.txt"
)

foreach ($file in $publishFiles) {
  if (Test-Path -LiteralPath $file) {
    $remotePath = Join-FtpPath $script:Config.remotePath $file
    Send-FtpFile -LocalPath (Resolve-Path -LiteralPath $file) -RemotePath $remotePath
  }
}

Get-ChildItem -LiteralPath ".\assets" -Recurse -File | ForEach-Object {
  $relativePath = $_.FullName.Substring((Resolve-Path ".").Path.Length + 1).Replace("\", "/")
  $remotePath = Join-FtpPath $script:Config.remotePath $relativePath
  Send-FtpFile -LocalPath $_.FullName -RemotePath $remotePath
}

Write-Host "Yanime quedo subido por FTP."
