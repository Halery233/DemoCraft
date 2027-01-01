#include "icvar.h"
#include "log.h"
#include "playback_overlay.h"

CON_COMMAND(csdm_ui, "Toggles the DemoCraft demo playback UI") {
    bool isVisible = !IsPlaybackPanelVisible();
    SetPlaybackPanelVisible(isVisible);
    Log("Playback panel %s", isVisible ? "shown" : "hidden");
}
