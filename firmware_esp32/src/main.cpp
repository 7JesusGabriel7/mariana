#include <Arduino.h>
#include <WiFi.h>
#include <WebServer.h>
#include <DNSServer.h>
#include <Preferences.h>
#include <HTTPClient.h>
#include <WiFiClientSecure.h>
#include <SPI.h>
#include <MFRC522.h>

// ============================================================================
// 1. CONFIGURACION POR DEFECTO Y ALMACENAMIENTO NVS (PREFERENCES)
// ============================================================================
const char* AP_SSID_PORTAL      = "Ferreteria-ESP32-WiFi";
const char* DEFAULT_SERVER_URL  = "https://iot-hxba.onrender.com";

Preferences preferences;
String wifiSsid   = "";
String wifiPass   = "";
String serverUrl  = DEFAULT_SERVER_URL;

// Servidores para el Portal Cautivo (Puerto DNS 53 y HTTP 80)
DNSServer dnsServer;
WebServer portalServer(80);
bool modoPortalCautivo = false;

// ============================================================================
// 2. PINES DEL LECTOR RFID RC522 (SDA EN GPIO 21)
// ============================================================================
#define PIN_BOOT_RESET    0    // Boton BOOT del ESP32 para forzar Portal Cautivo

#define PIN_RC522_SDA_SS  21   // SDA (SS) -> GPIO 21 (D21)
#define PIN_RC522_RST     22   // RST      -> GPIO 22 (D22)
#define PIN_RC522_SCK     18   // SCK      -> GPIO 18 (D18)
#define PIN_RC522_MISO    19   // MISO     -> GPIO 19 (D19)
#define PIN_RC522_MOSI    23   // MOSI     -> GPIO 23 (D23)

int pinSdaActual  = PIN_RC522_SDA_SS;
int pinRstActual  = PIN_RC522_RST;
int pinSckActual  = PIN_RC522_SCK;
int pinMisoActual = PIN_RC522_MISO;
int pinMosiActual = PIN_RC522_MOSI;

MFRC522 rfid(PIN_RC522_SDA_SS, PIN_RC522_RST);

unsigned long ultimoHeartbeatMs = 0;
const unsigned long INTERVALO_HEARTBEAT_MS = 12000;

// ============================================================================
// 3. FUNCIONES DE INICIALIZACION Y AUTO-DETECCION DEL RC522
// ============================================================================

bool esVersionRC522Valida(byte v) {
  return (v != 0x00 && v != 0xFF);
}

String formatearHexByte(byte v) {
  char buf[8];
  snprintf(buf, sizeof(buf), "0x%02X", v);
  return String(buf);
}

void activarPinesResetPosibles() {
  // Asegurar que RST (22 o 27) este en HIGH (sin tocar el 21 que ahora es SDA)
  const int pinesRst[] = {22, 27};
  for (int p : pinesRst) {
    pinMode(p, OUTPUT);
    digitalWrite(p, HIGH);
  }
  delay(15);
}

bool probarConfiguracionSPI(int sck, int miso, int mosi, int sda, int rst) {
  SPI.end();
  delay(10);

  activarPinesResetPosibles();
  pinMode(sda, OUTPUT);
  digitalWrite(sda, HIGH);

  SPI.begin(sck, miso, mosi, sda);
  rfid.PCD_Init(sda, rst);
  delay(25);

  byte ver = rfid.PCD_ReadRegister(rfid.VersionReg);
  if (esVersionRC522Valida(ver)) {
    pinSckActual  = sck;
    pinMisoActual = miso;
    pinMosiActual = mosi;
    pinSdaActual  = sda;
    pinRstActual  = rst;

    rfid.PCD_SetAntennaGain(rfid.RxGain_max);
    rfid.PCD_AntennaOn();
    Serial.printf("[RC522 OK] Detectado (Chip %s) en SCK=%d, MISO=%d, MOSI=%d, SDA=%d, RST=%d\n",
                  formatearHexByte(ver).c_str(), sck, miso, mosi, sda, rst);
    return true;
  }
  return false;
}

void inicializarRC522() {
  // 1. Configuracion principal solicitada: SDA=21, SCK=18, MISO=19, MOSI=23, RST=22
  if (probarConfiguracionSPI(18, 19, 23, 21, 22)) return;

  // 2. Respaldo por si MISO(19) y MOSI(23) estan invertidos con SDA=21
  if (probarConfiguracionSPI(18, 23, 19, 21, 22)) {
    Serial.println("[AUTO-CORRECCION] Se detectaron MISO y MOSI invertidos; corregido por software.");
    return;
  }

  // 3. Respaldo por si SDA quedo en GPIO 5
  if (probarConfiguracionSPI(18, 19, 23, 5, 22)) return;

  // Si ninguno respondio, dejar fijo en SDA=21 (18, 19, 23, 21, 22)
  probarConfiguracionSPI(18, 19, 23, 21, 22);
  Serial.println("[ALERTA RC522] Lectura SPI = 0x00/0xFF. Revisa los cables en 21, 18, 19, 22, 23 y 3.3V.");
}

String obtenerVersionRC522() {
  byte v = rfid.PCD_ReadRegister(rfid.VersionReg);
  return formatearHexByte(v);
}

void verificarSaludRC522() {
  byte v = rfid.PCD_ReadRegister(rfid.VersionReg);
  if (!esVersionRC522Valida(v)) {
    inicializarRC522();
    return;
  }

  byte txCtrl = rfid.PCD_ReadRegister(rfid.TxControlReg);
  if ((txCtrl & 0x03) != 0x03) {
    rfid.PCD_Init(pinSdaActual, pinRstActual);
    rfid.PCD_SetAntennaGain(rfid.RxGain_max);
    rfid.PCD_AntennaOn();
  }
}

String obtenerUIDHex() {
  String uidStr = "";
  for (byte i = 0; i < rfid.uid.size; i++) {
    if (rfid.uid.uidByte[i] < 0x10) {
      uidStr += "0";
    }
    uidStr += String(rfid.uid.uidByte[i], HEX);
  }
  uidStr.toUpperCase();
  return uidStr;
}

// ============================================================================
// 4. PORTAL CAUTIVO WIFI (MODO ACCESS POINT: "Ferreteria-ESP32-WiFi")
// ============================================================================

String generarHTMLPortal() {
  int n = WiFi.scanNetworks();
  String listaRedes = "";

  if (n <= 0) {
    listaRedes = "<p style='color:#a1a1aa;font-size:13px;'>No se encontraron redes cercanas. Recarga la pagina.</p>";
  } else {
    for (int i = 0; i < n; ++i) {
      String ssidItem = WiFi.SSID(i);
      int rssiItem = WiFi.RSSI(i);
      listaRedes += "<button type='button' class='net-btn' onclick=\"document.getElementById('ssid').value='" + ssidItem + "'\">";
      listaRedes += "<span>" + ssidItem + "</span><small>" + String(rssiItem) + " dBm</small></button>";
    }
  }

  String verChip = obtenerVersionRC522();
  bool chipOk = (verChip != "0x00" && verChip != "0xFF");

  String html = "<!DOCTYPE html><html lang='es'><head><meta charset='UTF-8'>";
  html += "<meta name='viewport' content='width=device-width,initial-scale=1.0'>";
  html += "<title>Configuracion ESP32 Ferreteria</title>";
  html += "<style>";
  html += "body{font-family:system-ui,sans-serif;background:#09090b;color:#fafafa;margin:0;padding:16px;display:flex;justify-content:center;}";
  html += ".card{background:#121216;border:1px solid #27272f;border-radius:12px;max-width:420px;width:100%;padding:20px;}";
  html += "h1{font-size:18px;margin:0 0 4px;color:#f97316;}p{font-size:13px;color:#a1a1aa;margin:0 0 16px;}";
  html += ".status{padding:10px 12px;border-radius:8px;font-size:12px;margin-bottom:16px;font-family:monospace;}";
  html += chipOk
            ? ".status{background:rgba(16,185,129,0.15);border:1px solid #10b981;color:#34d399;}"
            : ".status{background:rgba(239,68,68,0.15);border:1px solid #ef4444;color:#fca5a5;}";
  html += "label{display:block;font-size:12px;font-weight:600;color:#cbd5e1;margin-bottom:6px;margin-top:12px;}";
  html += "input{width:100%;box-sizing:border-box;padding:10px;border-radius:8px;border:1px solid #3f3f4a;background:#09090b;color:#fff;font-size:14px;}";
  html += ".net-list{max-height:150px;overflow-y:auto;display:flex;flex-direction:column;gap:6px;margin-bottom:10px;}";
  html += ".net-btn{display:flex;justify-content:space-between;background:#18181d;border:1px solid #27272f;color:#fafafa;padding:8px 10px;border-radius:6px;cursor:pointer;text-align:left;font-size:13px;}";
  html += ".net-btn:hover{border-color:#f97316;}";
  html += ".btn-save{width:100%;margin-top:18px;padding:12px;border:none;border-radius:8px;background:#f97316;color:#09090b;font-weight:700;font-size:14px;cursor:pointer;}";
  html += "</style></head><body><div class='card'>";
  html += "<h1>FERRETERIA POS - ESP32</h1>";
  html += "<p>Selecciona una red WiFi nueva para conectar el lector IoT</p>";
  if (wifiSsid.length() > 0) {
    html += "<div style='padding:8px 12px;border-radius:8px;background:rgba(245,158,11,0.15);border:1px solid #f59e0b;color:#fcd34d;font-size:12px;margin-bottom:12px;'>";
    html += "La red guardada <b>" + wifiSsid + "</b> no se encontro o no pudo conectar. Elige una red disponible abajo.</div>";
  }
  html += "<div class='status'>Estado Lector RC522 (SPI): <strong>" + verChip + "</strong> — ";
  html += chipOk ? "DETECTADO CORRECTAMENTE" : "NO DETECTADO (Revisa cables 21,18,19,22,23 y 3.3V)";
  html += "</div>";
  html += "<label>Redes WiFi Detectadas (Toca una para elegir):</label>";
  html += "<div class='net-list'>" + listaRedes + "</div>";
  html += "<form method='POST' action='/guardar'>";
  html += "<label>Nombre de Red WiFi (SSID)</label>";
  html += "<input type='text' id='ssid' name='ssid' value='" + wifiSsid + "' required placeholder='Ej. INFINITUM...'>";
  html += "<label>Contrasena WiFi</label>";
  html += "<input type='password' name='pass' value='" + wifiPass + "' placeholder='Contrasena de tu WiFi'>";
  html += "<label>URL del Servidor Backend (Render HTTPS o IP Local)</label>";
  html += "<input type='text' name='server' value='" + serverUrl + "' required placeholder='https://tu-app.onrender.com o http://192.168.1.81:3000'>";
  html += "<button type='submit' class='btn-save'>Guardar y Conectar ESP32</button>";
  html += "</form></div></body></html>";
  return html;
}

void iniciarPortalCautivo() {
  modoPortalCautivo = true;

  WiFi.disconnect(true);
  delay(100);
  WiFi.mode(WIFI_AP_STA);
  WiFi.softAP(AP_SSID_PORTAL);

  IPAddress ipAP = WiFi.softAPIP();
  Serial.println("\n==========================================");
  Serial.println("  PORTAL CAUTIVO WIFI ACTIVADO");
  Serial.printf("  1. Conectate a la red WiFi: %s\n", AP_SSID_PORTAL);
  Serial.printf("  2. Abre en tu navegador:    http://%s\n", ipAP.toString().c_str());
  Serial.println("==========================================\n");

  dnsServer.start(53, "*", ipAP);

  portalServer.on("/", HTTP_GET, []() {
    portalServer.send(200, "text/html", generarHTMLPortal());
  });

  // Rutas de deteccion automatica de Portal Cautivo para Android, iOS y Windows
  auto redirigirAlPortal = []() {
    portalServer.sendHeader("Location", String("http://") + WiFi.softAPIP().toString() + "/", true);
    portalServer.send(302, "text/plain", "");
  };
  portalServer.on("/generate_204", HTTP_GET, redirigirAlPortal);
  portalServer.on("/gen_204", HTTP_GET, redirigirAlPortal);
  portalServer.on("/hotspot-detect.html", HTTP_GET, redirigirAlPortal);
  portalServer.on("/connecttest.txt", HTTP_GET, redirigirAlPortal);
  portalServer.on("/redirect", HTTP_GET, redirigirAlPortal);

  portalServer.on("/guardar", HTTP_POST, []() {
    String nuevoSsid   = portalServer.arg("ssid");
    String nuevoPass   = portalServer.arg("pass");
    String nuevoServer = portalServer.arg("server");

    nuevoSsid.trim();
    nuevoPass.trim();
    nuevoServer.trim();

    while (nuevoServer.endsWith("/")) {
      nuevoServer.remove(nuevoServer.length() - 1);
    }

    // Si el usuario ingresa un dominio de Render sin protocolo o con http://, forzar https://
    if (!nuevoServer.startsWith("http://") && !nuevoServer.startsWith("https://")) {
      if (nuevoServer.indexOf("onrender.com") >= 0) {
        nuevoServer = "https://" + nuevoServer;
      } else {
        nuevoServer = "http://" + nuevoServer;
      }
    } else if (nuevoServer.startsWith("http://") && nuevoServer.indexOf("onrender.com") >= 0) {
      nuevoServer.replace("http://", "https://");
    }

    preferences.begin("ferreteria", false);
    preferences.putString("ssid", nuevoSsid);
    preferences.putString("pass", nuevoPass);
    preferences.putString("server", nuevoServer);
    preferences.end();

    String resp = "<!DOCTYPE html><html><body style='background:#09090b;color:#10b981;font-family:sans-serif;text-align:center;padding:40px;'>";
    resp += "<h2>Configuracion Guardada</h2><p>El ESP32 se reiniciara ahora y se conectara a <b>" + nuevoSsid + "</b>.</p></body></html>";
    portalServer.send(200, "text/html", resp);

    delay(1500);
    ESP.restart();
  });

  portalServer.onNotFound([]() {
    portalServer.sendHeader("Location", String("http://") + WiFi.softAPIP().toString(), true);
    portalServer.send(302, "text/plain", "");
  });

  portalServer.begin();
}

bool conectarWiFiGuardado() {
  if (wifiSsid.length() == 0) {
    Serial.println("[WIFI] No hay credenciales guardadas en memoria.");
    return false;
  }

  WiFi.disconnect(true);
  delay(100);
  WiFi.mode(WIFI_STA);

  Serial.printf("\n[WIFI] Buscando si la red guardada '%s' esta al alcance...\n", wifiSsid.c_str());
  int numRedes = WiFi.scanNetworks();
  bool redEncontrada = false;

  for (int i = 0; i < numRedes; i++) {
    if (WiFi.SSID(i) == wifiSsid) {
      redEncontrada = true;
      break;
    }
  }

  if (!redEncontrada) {
    Serial.printf("[WIFI] La red '%s' NO se encuentra cerca. Abriendo Portal Cautivo para conectar a una red nueva...\n",
                  wifiSsid.c_str());
    return false;
  }

  Serial.printf("[WIFI] Red '%s' detectada. Conectando...\n", wifiSsid.c_str());
  WiFi.begin(wifiSsid.c_str(), wifiPass.c_str());

  int intentos = 0;
  while (WiFi.status() != WL_CONNECTED && intentos < 20) {
    delay(500);
    Serial.print(".");
    intentos++;

    if (digitalRead(PIN_BOOT_RESET) == LOW) {
      Serial.println("\n[BOOT] Boton presionado. Abriendo Portal Cautivo...");
      return false;
    }
  }
  Serial.println();

  if (WiFi.status() == WL_CONNECTED) {
    Serial.print("[WIFI OK] Conectado. IP del ESP32: ");
    Serial.println(WiFi.localIP());
    return true;
  }

  Serial.println("[WIFI] No se pudo autenticar en la red guardada. Abriendo Portal Cautivo...");
  return false;
}

// ============================================================================
// 5. COMUNICACION HTTP / HTTPS (LOCAL DOCKER Y RENDER CLOUD)
// ============================================================================

int realizarPeticionGET(const String& url, int timeoutMs, String* respuestaOut = nullptr) {
  int httpCode = -1;

  if (url.startsWith("https://")) {
    // IMPORTANTE: secureClient debe declararse ANTES de HTTPClient http
    // para que ~HTTPClient() se destruya primero mientras secureClient sigue vivo.
    WiFiClientSecure secureClient;
    secureClient.setInsecure();

    HTTPClient http;
    http.setTimeout(timeoutMs);
    http.setFollowRedirects(HTTPC_STRICT_FOLLOW_REDIRECTS);

    if (http.begin(secureClient, url)) {
      httpCode = http.GET();
      if (httpCode > 0 && respuestaOut != nullptr) {
        *respuestaOut = http.getString();
      }
      http.end();
    }
  } else {
    // IMPORTANTE: plainClient debe declararse ANTES de HTTPClient http
    WiFiClient plainClient;

    HTTPClient http;
    http.setTimeout(timeoutMs);
    http.setFollowRedirects(HTTPC_STRICT_FOLLOW_REDIRECTS);

    if (http.begin(plainClient, url)) {
      httpCode = http.GET();
      if (httpCode > 0 && respuestaOut != nullptr) {
        *respuestaOut = http.getString();
      }
      http.end();
    }
  }

  return httpCode;
}

void enviarHeartbeat() {
  if (WiFi.status() != WL_CONNECTED) return;

  verificarSaludRC522();
  String versionChip = obtenerVersionRC522();

  String ipLocal = WiFi.localIP().toString();
  int rssi = WiFi.RSSI();
  String url = serverUrl + "/api/esp32/ping?ip=" + ipLocal +
               "&rssi=" + String(rssi) + "&rc522=" + versionChip;

  int httpCode = realizarPeticionGET(url, 6000);

  if (httpCode != HTTP_CODE_OK) {
    Serial.printf("[HEARTBEAT] Fallo al contactar %s (HTTP %d)\n", serverUrl.c_str(), httpCode);
  }
}

void enviarLecturaRFID(const String& uid) {
  if (WiFi.status() != WL_CONNECTED) return;

  String ipLocal = WiFi.localIP().toString();
  String url = serverUrl + "/api/rfid?uid=" + uid + "&ip=" + ipLocal;

  Serial.println("[RFID] Enviando lectura: " + url);
  String respuesta = "";
  int httpCode = realizarPeticionGET(url, 8000, &respuesta);

  if (httpCode > 0) {
    Serial.printf("[SERVIDOR HTTP %d] %s\n", httpCode, respuesta.c_str());
  } else {
    Serial.printf("[ERROR HTTP/HTTPS] Codigo: %d (Verifica la URL del servidor)\n", httpCode);
  }

  verificarSaludRC522();
}

// ============================================================================
// 6. SETUP Y LOOP PRINCIPAL
// ============================================================================

void setup() {
  Serial.begin(115200);
  pinMode(PIN_BOOT_RESET, INPUT_PULLUP);
  delay(200);

  Serial.println("\n==========================================");
  Serial.println("  SISTEMA POS & LEALTAD IOT - ESP32 RC522 ");
  Serial.println("==========================================");

  preferences.begin("ferreteria", true);
  wifiSsid  = preferences.getString("ssid", "");
  wifiPass  = preferences.getString("pass", "");
  serverUrl = preferences.getString("server", DEFAULT_SERVER_URL);
  preferences.end();

  serverUrl.trim();
  while (serverUrl.endsWith("/")) {
    serverUrl.remove(serverUrl.length() - 1);
  }
  if (serverUrl.startsWith("http://") && serverUrl.indexOf("onrender.com") >= 0) {
    serverUrl.replace("http://", "https://");
  } else if (!serverUrl.startsWith("http://") && !serverUrl.startsWith("https://")) {
    serverUrl = (serverUrl.indexOf("onrender.com") >= 0 ? "https://" : "http://") + serverUrl;
  }
  Serial.println("[CONFIG] Servidor destino: " + serverUrl);

  inicializarRC522();

  if (!conectarWiFiGuardado()) {
    iniciarPortalCautivo();
    return;
  }

  inicializarRC522();
  enviarHeartbeat();
  ultimoHeartbeatMs = millis();
}

void loop() {
  if (modoPortalCautivo) {
    dnsServer.processNextRequest();
    portalServer.handleClient();
    return;
  }

  if (digitalRead(PIN_BOOT_RESET) == LOW) {
    delay(400);
    if (digitalRead(PIN_BOOT_RESET) == LOW) {
      iniciarPortalCautivo();
      return;
    }
  }

  if (WiFi.status() != WL_CONNECTED) {
    if (!conectarWiFiGuardado()) {
      iniciarPortalCautivo();
      return;
    }
    inicializarRC522();
  }

  // Prioridad 1: Leer tarjeta RFID inmediatamente sin esperar al heartbeat
  if (rfid.PICC_IsNewCardPresent() && rfid.PICC_ReadCardSerial()) {
    String uidDetectado = obtenerUIDHex();
    Serial.println("\n[RC522] Tarjeta detectada -> UID: " + uidDetectado);

    rfid.PICC_HaltA();
    rfid.PCD_StopCrypto1();

    enviarLecturaRFID(uidDetectado);
    ultimoHeartbeatMs = millis(); // El envio RFID ya cuenta como latido
    delay(400);
    return;
  }

  // Prioridad 2: Enviar latido periodico cada 12 segundos
  if (millis() - ultimoHeartbeatMs >= INTERVALO_HEARTBEAT_MS) {
    ultimoHeartbeatMs = millis();
    enviarHeartbeat();
  }

  delay(15);
}
