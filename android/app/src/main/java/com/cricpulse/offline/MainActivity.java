package com.cricpulse.offline;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(LocalSyncPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
