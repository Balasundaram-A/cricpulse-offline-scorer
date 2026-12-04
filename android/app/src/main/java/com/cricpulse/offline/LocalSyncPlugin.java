package com.cricpulse.offline;

import android.content.Context;
import android.net.nsd.NsdManager;
import android.net.nsd.NsdServiceInfo;
import android.net.wifi.p2p.WifiP2pManager;
import android.os.Looper;
import android.util.Base64;
import android.util.Log;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(name = "LocalSync")
public class LocalSyncPlugin extends Plugin {
    private static final String TAG = "CricPulseLocalSync";
    private static final String WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";

    private ServerSocket serverSocket;
    private Socket clientSocket;
    private final CopyOnWriteArrayList<Socket> connectedClients = new CopyOnWriteArrayList<>();
    private final ExecutorService executor = Executors.newCachedThreadPool();
    private volatile boolean hosting = false;
    private volatile boolean viewing = false;

    private NsdManager nsdManager;
    private NsdManager.RegistrationListener registrationListener;

    @PluginMethod
    public void startHost(PluginCall call) {
        int port = call.getInt("port", 8765);
        String serviceName = call.getString("serviceName", "CricPulse");

        stopHostInternal();
        executor.execute(() -> {
            try {
                serverSocket = new ServerSocket(port);
                hosting = true;
                registerNsd(serviceName, port);
                String ip = findLocalIpv4Address();

                JSObject result = new JSObject();
                result.put("host", ip);
                result.put("port", port);
                result.put("transport", "lan-ws");
                call.resolve(result);

                while (hosting && serverSocket != null && !serverSocket.isClosed()) {
                    Socket peer = serverSocket.accept();
                    executor.execute(() -> handleServerPeer(peer));
                }
            } catch (IOException e) {
                if (hosting) {
                    call.reject("Failed to start local sync server: " + e.getMessage());
                }
            }
        });
    }

    @PluginMethod
    public void stopHost(PluginCall call) {
        stopHostInternal();
        call.resolve();
    }

    @PluginMethod
    public void startWifiDirectGroup(PluginCall call) {
        try {
            WifiP2pManager manager = (WifiP2pManager) getContext().getSystemService(Context.WIFI_P2P_SERVICE);
            if (manager == null) {
                call.reject("Wi-Fi Direct not supported on this device");
                return;
            }
            WifiP2pManager.Channel channel = manager.initialize(getContext(), Looper.getMainLooper(), null);
            manager.createGroup(channel, new WifiP2pManager.ActionListener() {
                @Override
                public void onSuccess() {
                    JSObject res = new JSObject();
                    res.put("host", "192.168.49.1");
                    res.put("port", 8765);
                    call.resolve(res);
                }

                @Override
                public void onFailure(int reason) {
                    call.reject("Wi-Fi Direct createGroup failed with code " + reason);
                }
            });
        } catch (SecurityException se) {
            call.reject("Missing nearby Wi-Fi/location permission: " + se.getMessage());
        }
    }

    @PluginMethod
    public void discoverPeers(PluginCall call) {
        JSObject res = new JSObject();
        res.put("peers", new JSArray());
        call.resolve(res);
    }

    @PluginMethod
    public void connectToHost(PluginCall call) {
        String host = call.getString("host");
        int port = call.getInt("port", 8765);
        if (host == null || host.isEmpty()) {
            call.reject("Host IP required");
            return;
        }

        disconnectInternal();
        executor.execute(() -> {
            try {
                Socket sock = new Socket(host, port);
                performClientHandshake(sock, host, port);
                clientSocket = sock;
                viewing = true;

                JSObject res = new JSObject();
                res.put("connected", true);
                call.resolve(res);

                readWebSocketLoop(sock, false);
            } catch (Exception e) {
                call.reject("Unable to connect to scorer: " + e.getMessage());
            }
        });
    }

    @PluginMethod
    public void sendMessage(PluginCall call) {
        String message = call.getString("message");
        if (message == null) {
            call.reject("Message required");
            return;
        }

        executor.execute(() -> {
            try {
                if (hosting) {
                    for (Socket peer : connectedClients) {
                        if (peer.isClosed()) {
                            connectedClients.remove(peer);
                            continue;
                        }
                        try {
                            writeWsTextFrame(peer.getOutputStream(), message, false);
                        } catch (IOException ex) {
                            connectedClients.remove(peer);
                        }
                    }
                }
                if (viewing && clientSocket != null && !clientSocket.isClosed()) {
                    writeWsTextFrame(clientSocket.getOutputStream(), message, true);
                }
                call.resolve();
            } catch (IOException e) {
                call.reject("Send failed: " + e.getMessage());
            }
        });
    }

    @PluginMethod
    public void disconnect(PluginCall call) {
        disconnectInternal();
        call.resolve();
    }

    private void handleServerPeer(Socket peer) {
        try {
            BufferedInputStream in = new BufferedInputStream(peer.getInputStream());
            String headers = readHttpHeaders(in);
            String secKey = extractHeader(headers, "Sec-WebSocket-Key");
            if (secKey == null) {
                peer.close();
                return;
            }
            String accept = sha1Base64(secKey.trim() + WS_GUID);
            String response = "HTTP/1.1 101 Switching Protocols\r\n"
                    + "Upgrade: websocket\r\n"
                    + "Connection: Upgrade\r\n"
                    + "Sec-WebSocket-Accept: " + accept + "\r\n\r\n";
            peer.getOutputStream().write(response.getBytes(StandardCharsets.UTF_8));
            peer.getOutputStream().flush();

            connectedClients.add(peer);
            notifyConnection("connected");
            readWebSocketLoopFromStream(peer, in);
        } catch (Exception e) {
            Log.d(TAG, "Peer closed: " + e.getMessage());
        } finally {
            connectedClients.remove(peer);
            try {
                peer.close();
            } catch (IOException ignored) {}
        }
    }

    private void performClientHandshake(Socket sock, String host, int port) throws Exception {
        byte[] keyBytes = new byte[16];
        new SecureRandom().nextBytes(keyBytes);
        String key = Base64.encodeToString(keyBytes, Base64.NO_WRAP);
        String req = "GET / HTTP/1.1\r\n"
                + "Host: " + host + ":" + port + "\r\n"
                + "Upgrade: websocket\r\n"
                + "Connection: Upgrade\r\n"
                + "Sec-WebSocket-Key: " + key + "\r\n"
                + "Sec-WebSocket-Version: 13\r\n\r\n";
        sock.getOutputStream().write(req.getBytes(StandardCharsets.UTF_8));
        sock.getOutputStream().flush();
        String response = readHttpHeaders(sock.getInputStream());
        if (!response.contains("101")) {
            throw new IOException("WebSocket upgrade rejected");
        }
        notifyConnection("connected");
    }

    private void readWebSocketLoop(Socket sock, boolean isHost) throws IOException {
        readWebSocketLoopFromStream(sock, new BufferedInputStream(sock.getInputStream()));
        if (!isHost) {
            notifyConnection("disconnected");
        }
    }

    private void readWebSocketLoopFromStream(Socket sock, InputStream in) throws IOException {
        while (!sock.isClosed()) {
            int b1 = in.read();
            if (b1 < 0) break;
            int opcode = b1 & 0x0F;
            int b2 = in.read();
            if (b2 < 0) break;
            boolean masked = (b2 & 0x80) != 0;
            long len = b2 & 0x7F;
            if (len == 126) {
                len = ((in.read() & 0xFF) << 8) | (in.read() & 0xFF);
            } else if (len == 127) {
                len = 0;
                for (int i = 0; i < 8; i++) {
                    len = (len << 8) | (in.read() & 0xFF);
                }
            }
            byte[] mask = new byte[4];
            if (masked) {
                readFully(in, mask);
            }
            byte[] payload = new byte[(int) len];
            readFully(in, payload);
            if (masked) {
                for (int i = 0; i < payload.length; i++) {
                    payload[i] ^= mask[i % 4];
                }
            }
            if (opcode == 0x8) break; // close frame
            if (opcode == 0x1 || opcode == 0x2) {
                String text = new String(payload, StandardCharsets.UTF_8);
                JSObject evt = new JSObject();
                evt.put("message", text);
                notifyListeners("onSyncMessage", evt);
            }
        }
    }

    private void writeWsTextFrame(OutputStream out, String text, boolean maskPayload) throws IOException {
        byte[] payload = text.getBytes(StandardCharsets.UTF_8);
        ByteArrayOutputStream frame = new ByteArrayOutputStream();
        frame.write(0x81);
        int maskBit = maskPayload ? 0x80 : 0x00;
        if (payload.length < 126) {
            frame.write(maskBit | payload.length);
        } else if (payload.length <= 65535) {
            frame.write(maskBit | 126);
            frame.write((payload.length >> 8) & 0xFF);
            frame.write(payload.length & 0xFF);
        } else {
            frame.write(maskBit | 127);
            long l = payload.length;
            for (int i = 7; i >= 0; i--) {
                frame.write((int) ((l >> (8 * i)) & 0xFF));
            }
        }
        if (maskPayload) {
            byte[] mask = new byte[4];
            new SecureRandom().nextBytes(mask);
            frame.write(mask);
            for (int i = 0; i < payload.length; i++) {
                frame.write(payload[i] ^ mask[i % 4]);
            }
        } else {
            frame.write(payload);
        }
        synchronized (out) {
            out.write(frame.toByteArray());
            out.flush();
        }
    }

    private void notifyConnection(String status) {
        JSObject evt = new JSObject();
        evt.put("status", status);
        notifyListeners("onConnectionChanged", evt);
    }

    private String readHttpHeaders(InputStream in) throws IOException {
        ByteArrayOutputStream buf = new ByteArrayOutputStream();
        int prev4 = 0;
        int b;
        while ((b = in.read()) != -1) {
            buf.write(b);
            prev4 = ((prev4 << 8) | (b & 0xFF));
            if (prev4 == 0x0D0A0D0A) break;
        }
        return buf.toString(StandardCharsets.UTF_8.name());
    }

    private void readFully(InputStream in, byte[] dst) throws IOException {
        int off = 0;
        while (off < dst.length) {
            int r = in.read(dst, off, dst.length - off);
            if (r < 0) throw new IOException("Unexpected EOF");
            off += r;
        }
    }

    private String extractHeader(String headers, String name) {
        for (String line : headers.split("\r\n")) {
            int idx = line.indexOf(':');
            if (idx > 0 && line.substring(0, idx).trim().equalsIgnoreCase(name)) {
                return line.substring(idx + 1).trim();
            }
        }
        return null;
    }

    private String sha1Base64(String input) throws Exception {
        MessageDigest md = MessageDigest.getInstance("SHA-1");
        byte[] digest = md.digest(input.getBytes(StandardCharsets.UTF_8));
        return Base64.encodeToString(digest, Base64.NO_WRAP);
    }

    private String findLocalIpv4Address() {
        try {
            List<NetworkInterface> interfaces = Collections.list(NetworkInterface.getNetworkInterfaces());
            for (NetworkInterface nif : interfaces) {
                if (!nif.isUp() || nif.isLoopback()) continue;
                for (InetAddress addr : Collections.list(nif.getInetAddresses())) {
                    if (addr instanceof Inet4Address && !addr.isLoopbackAddress()) {
                        return addr.getHostAddress();
                    }
                }
            }
        } catch (Exception ignored) {}
        return "127.0.0.1";
    }

    private void registerNsd(String serviceName, int port) {
        try {
            nsdManager = (NsdManager) getContext().getSystemService(Context.NSD_SERVICE);
            if (nsdManager == null) return;
            NsdServiceInfo info = new NsdServiceInfo();
            info.setServiceName(serviceName);
            info.setServiceType("_cricpulse._tcp.");
            info.setPort(port);
            registrationListener = new NsdManager.RegistrationListener() {
                @Override public void onServiceRegistered(NsdServiceInfo nsdServiceInfo) {}
                @Override public void onRegistrationFailed(NsdServiceInfo serviceInfo, int errorCode) {}
                @Override public void onServiceUnregistered(NsdServiceInfo arg0) {}
                @Override public void onUnregistrationFailed(NsdServiceInfo serviceInfo, int errorCode) {}
            };
            nsdManager.registerService(info, NsdManager.PROTOCOL_DNS_SD, registrationListener);
        } catch (Exception ignored) {}
    }

    private void stopHostInternal() {
        hosting = false;
        try {
            if (nsdManager != null && registrationListener != null) {
                nsdManager.unregisterService(registrationListener);
            }
        } catch (Exception ignored) {}
        registrationListener = null;
        for (Socket peer : connectedClients) {
            try { peer.close(); } catch (IOException ignored) {}
        }
        connectedClients.clear();
        try {
            if (serverSocket != null) serverSocket.close();
        } catch (IOException ignored) {}
        serverSocket = null;
    }

    private void disconnectInternal() {
        viewing = false;
        try {
            if (clientSocket != null) clientSocket.close();
        } catch (IOException ignored) {}
        clientSocket = null;
    }
}

