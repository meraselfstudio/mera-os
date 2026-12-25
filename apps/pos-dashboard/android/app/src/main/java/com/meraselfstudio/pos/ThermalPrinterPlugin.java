package com.meraselfstudio.pos;

import android.Manifest;
import android.annotation.SuppressLint;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothManager;
import android.bluetooth.BluetoothSocket;
import android.content.Context;
import android.os.Build;
import android.util.Base64;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.io.IOException;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Native Android Bluetooth Classic (SPP / RFCOMM) Thermal Printer Plugin
 * Designed for 58mm/80mm ESC/POS printers such as Iware MP-58SB.
 */
@CapacitorPlugin(
    name = "ThermalPrinter",
    permissions = {
        @Permission(
            alias = "bluetooth",
            strings = {
                Manifest.permission.BLUETOOTH_CONNECT,
                Manifest.permission.BLUETOOTH_SCAN
            }
        ),
        @Permission(
            alias = "bluetoothLegacy",
            strings = {
                Manifest.permission.BLUETOOTH,
                Manifest.permission.BLUETOOTH_ADMIN
            }
        )
    }
)
public class ThermalPrinterPlugin extends Plugin {

    private static final UUID SPP_UUID = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB");
    private static final int WRITE_CHUNK_SIZE = 256;
    private static final long WRITE_CHUNK_DELAY_MS = 25L;

    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private final Object socketLock = new Object();

    private BluetoothSocket socket;
    private OutputStream outputStream;
    private String connectedAddress;
    private String connectedName;

    private BluetoothAdapter getBluetoothAdapter() {
        BluetoothManager manager = (BluetoothManager) getContext().getSystemService(Context.BLUETOOTH_SERVICE);
        if (manager != null) {
            return manager.getAdapter();
        }
        return BluetoothAdapter.getDefaultAdapter();
    }

    private boolean hasBluetoothPermission() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            return getPermissionState("bluetooth") == PermissionState.GRANTED;
        }
        return true;
    }

    private void ensurePermissionAndRun(PluginCall call, String callbackName) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !hasBluetoothPermission()) {
            requestPermissionForAlias("bluetooth", call, callbackName);
            return;
        }
        if ("listPairedDevicesPermCallback".equals(callbackName)) {
            doListPairedDevices(call);
        } else if ("connectPermCallback".equals(callbackName)) {
            doConnect(call);
        } else if ("writeBase64PermCallback".equals(callbackName)) {
            doWriteBase64(call);
        }
    }

    @PluginMethod
    public void listPairedDevices(PluginCall call) {
        ensurePermissionAndRun(call, "listPairedDevicesPermCallback");
    }

    @PermissionCallback
    private void listPairedDevicesPermCallback(PluginCall call) {
        if (!hasBluetoothPermission()) {
            call.reject("Izin Bluetooth ditolak. Aktifkan izin Perangkat Terdekat di Pengaturan Android.");
            return;
        }
        doListPairedDevices(call);
    }

    @SuppressLint("MissingPermission")
    private void doListPairedDevices(PluginCall call) {
        BluetoothAdapter adapter = getBluetoothAdapter();
        if (adapter == null) {
            call.reject("Perangkat ini tidak mendukung Bluetooth.");
            return;
        }
        if (!adapter.isEnabled()) {
            call.reject("Bluetooth sedang mati. Nyalakan Bluetooth di tablet terlebih dahulu.");
            return;
        }

        Set<BluetoothDevice> bonded = adapter.getBondedDevices();
        List<BluetoothDevice> sorted = new ArrayList<>();
        if (bonded != null) {
            sorted.addAll(bonded);
        }

        // Prioritize thermal printers (Iware, MP-58, RPP, MPT, POS, Thermal, etc.)
        Collections.sort(sorted, (a, b) -> {
            boolean aLikely = isLikelyPrinter(a.getName());
            boolean bLikely = isLikelyPrinter(b.getName());
            if (aLikely && !bLikely) return -1;
            if (!aLikely && bLikely) return 1;
            String nameA = a.getName() != null ? a.getName() : "";
            String nameB = b.getName() != null ? b.getName() : "";
            return nameA.compareToIgnoreCase(nameB);
        });

        JSArray arr = new JSArray();
        for (BluetoothDevice device : sorted) {
            JSObject obj = new JSObject();
            obj.put("name", device.getName() != null ? device.getName() : "Bluetooth Device");
            obj.put("address", device.getAddress());
            obj.put("isLikelyPrinter", isLikelyPrinter(device.getName()));
            arr.put(obj);
        }

        JSObject ret = new JSObject();
        ret.put("devices", arr);
        call.resolve(ret);
    }

    private boolean isLikelyPrinter(String name) {
        if (name == null) return false;
        String lower = name.toLowerCase();
        return lower.contains("iware")
            || lower.contains("mp-58")
            || lower.contains("mp58")
            || lower.contains("58")
            || lower.contains("80")
            || lower.contains("rpp")
            || lower.contains("mpt")
            || lower.contains("pos")
            || lower.contains("print")
            || lower.contains("thermal")
            || lower.contains("panda")
            || lower.contains("eppos")
            || lower.contains("blue");
    }

    @PluginMethod
    public void connect(PluginCall call) {
        ensurePermissionAndRun(call, "connectPermCallback");
    }

    @PermissionCallback
    private void connectPermCallback(PluginCall call) {
        if (!hasBluetoothPermission()) {
            call.reject("Izin Bluetooth ditolak.");
            return;
        }
        doConnect(call);
    }

    private void doConnect(PluginCall call) {
        final String address = call.getString("address");
        if (address == null || address.trim().isEmpty()) {
            call.reject("Alamat MAC printer wajib diisi.");
            return;
        }

        executor.execute(() -> {
            try {
                connectInternal(address.trim());
                JSObject ret = new JSObject();
                ret.put("isConnected", true);
                ret.put("deviceName", connectedName);
                ret.put("deviceAddress", connectedAddress);
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("Gagal menyambung ke printer: " + e.getMessage());
            }
        });
    }

    @SuppressLint("MissingPermission")
    private void connectInternal(String address) throws IOException {
        synchronized (socketLock) {
            BluetoothAdapter adapter = getBluetoothAdapter();
            if (adapter == null) {
                throw new IOException("Bluetooth tidak tersedia di perangkat ini.");
            }
            if (!adapter.isEnabled()) {
                throw new IOException("Bluetooth mati. Nyalakan Bluetooth tablet terlebih dahulu.");
            }

            // Already connected to the same printer
            if (socket != null && socket.isConnected() && outputStream != null && address.equalsIgnoreCase(connectedAddress)) {
                return;
            }

            closeSocketLocked();

            try {
                if (adapter.isDiscovering()) {
                    adapter.cancelDiscovery();
                }
            } catch (Exception ignored) {
            }

            BluetoothDevice device = adapter.getRemoteDevice(address);
            BluetoothSocket newSocket = null;
            IOException lastError = null;

            // Try standard secure SPP socket first, then fallback to insecure SPP (common for Iware MP-58SB)
            try {
                newSocket = device.createRfcommSocketToServiceRecord(SPP_UUID);
                newSocket.connect();
            } catch (IOException e1) {
                lastError = e1;
                try {
                    if (newSocket != null) newSocket.close();
                } catch (Exception ignored) {
                }
                try {
                    newSocket = device.createInsecureRfcommSocketToServiceRecord(SPP_UUID);
                    newSocket.connect();
                    lastError = null;
                } catch (IOException e2) {
                    lastError = e2;
                    try {
                        if (newSocket != null) newSocket.close();
                    } catch (Exception ignored) {
                    }
                    // Final fallback via reflection channel 1 (helps on some older Android tablets)
                    try {
                        newSocket = (BluetoothSocket) device.getClass()
                            .getMethod("createRfcommSocket", int.class)
                            .invoke(device, 1);
                        if (newSocket != null) {
                            newSocket.connect();
                            lastError = null;
                        }
                    } catch (Exception e3) {
                        try {
                            if (newSocket != null) newSocket.close();
                        } catch (Exception ignored) {
                        }
                    }
                }
            }

            if (lastError != null || newSocket == null || !newSocket.isConnected()) {
                throw new IOException(lastError != null ? lastError.getMessage() : "Printer tidak merespons. Pastikan printer menyala & sudah dipair di pengaturan Bluetooth Android.");
            }

            socket = newSocket;
            outputStream = newSocket.getOutputStream();
            connectedAddress = device.getAddress();
            connectedName = device.getName() != null ? device.getName() : "Thermal Printer";
        }
    }

    private void closeSocketLocked() {
        try {
            if (outputStream != null) {
                outputStream.close();
            }
        } catch (Exception ignored) {
        }
        try {
            if (socket != null) {
                socket.close();
            }
        } catch (Exception ignored) {
        }
        outputStream = null;
        socket = null;
    }

    @PluginMethod
    public void disconnect(PluginCall call) {
        executor.execute(() -> {
            synchronized (socketLock) {
                closeSocketLocked();
            }
            JSObject ret = new JSObject();
            ret.put("isConnected", false);
            call.resolve(ret);
        });
    }

    @PluginMethod
    public void getStatus(PluginCall call) {
        synchronized (socketLock) {
            boolean connected = socket != null && socket.isConnected() && outputStream != null;
            JSObject ret = new JSObject();
            ret.put("isConnected", connected);
            ret.put("deviceName", connectedName);
            ret.put("deviceAddress", connectedAddress);
            call.resolve(ret);
        }
    }

    @PluginMethod
    public void writeBase64(PluginCall call) {
        ensurePermissionAndRun(call, "writeBase64PermCallback");
    }

    @PermissionCallback
    private void writeBase64PermCallback(PluginCall call) {
        if (!hasBluetoothPermission()) {
            call.reject("Izin Bluetooth ditolak.");
            return;
        }
        doWriteBase64(call);
    }

    private void doWriteBase64(PluginCall call) {
        final String base64 = call.getString("data");
        final String address = call.getString("address");

        if (base64 == null || base64.isEmpty()) {
            call.reject("Data cetak kosong.");
            return;
        }

        final byte[] bytes;
        try {
            bytes = Base64.decode(base64, Base64.DEFAULT);
        } catch (IllegalArgumentException e) {
            call.reject("Format data cetak tidak valid.");
            return;
        }

        executor.execute(() -> {
            String targetAddress = (address != null && !address.trim().isEmpty()) ? address.trim() : connectedAddress;
            try {
                writeWithAutoReconnect(bytes, targetAddress);
                JSObject ret = new JSObject();
                ret.put("success", true);
                ret.put("deviceName", connectedName);
                ret.put("deviceAddress", connectedAddress);
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("Gagal mencetak ke printer: " + e.getMessage());
            }
        });
    }

    private void writeWithAutoReconnect(byte[] bytes, String targetAddress) throws IOException {
        synchronized (socketLock) {
            if (socket == null || !socket.isConnected() || outputStream == null) {
                if (targetAddress == null || targetAddress.isEmpty()) {
                    throw new IOException("Printer belum dipilih. Hubungkan printer terlebih dahulu.");
                }
                connectInternal(targetAddress);
            }

            try {
                writeChunkedLocked(bytes);
            } catch (IOException firstError) {
                // Socket may be stale (e.g. printer was restarted). Reconnect once and retry.
                closeSocketLocked();
                if (targetAddress == null || targetAddress.isEmpty()) {
                    throw firstError;
                }
                connectInternal(targetAddress);
                writeChunkedLocked(bytes);
            }
        }
    }

    private void writeChunkedLocked(byte[] bytes) throws IOException {
        int offset = 0;
        while (offset < bytes.length) {
            int len = Math.min(WRITE_CHUNK_SIZE, bytes.length - offset);
            outputStream.write(bytes, offset, len);
            outputStream.flush();
            offset += len;
            if (offset < bytes.length) {
                try {
                    Thread.sleep(WRITE_CHUNK_DELAY_MS);
                } catch (InterruptedException ignored) {
                    Thread.currentThread().interrupt();
                }
            }
        }
    }

    @Override
    protected void handleOnDestroy() {
        synchronized (socketLock) {
            closeSocketLocked();
        }
        executor.shutdownNow();
        super.handleOnDestroy();
    }
}
