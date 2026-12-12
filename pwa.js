(function(){
  if ("serviceWorker" in navigator && !location.hostname.includes("claudeusercontent.com")) {
    let waitingServiceWorker=null;
    const updateReloadBtn=document.getElementById("updateReloadBtn");
    const showUpdateBanner=(worker)=>{
      waitingServiceWorker=worker;
      if(updateReloadBtn) updateReloadBtn.hidden=false;
    };

    let refreshingForUpdate=false;
    let serviceWorkerRegistration=null;

    navigator.serviceWorker.register("service-worker.js", { scope: "./" })
      .then((registration) => {
        serviceWorkerRegistration=registration;
        if(registration.waiting) showUpdateBanner(registration.waiting);
        registration.addEventListener("updatefound", () => {
          const newWorker=registration.installing;
          if(!newWorker) return;
          newWorker.addEventListener("statechange", () => {
            if(newWorker.state==="installed" && navigator.serviceWorker.controller){
              showUpdateBanner(newWorker);
            }
          });
        });
      })
      .catch((err) => console.warn("SW registration failed", err));

    if(updateReloadBtn){
      updateReloadBtn.addEventListener("click", async () => {
        updateReloadBtn.disabled=true;
        updateReloadBtn.textContent="Refreshing...";
        try{
          const registration=serviceWorkerRegistration || await navigator.serviceWorker.getRegistration();
          if(registration) await registration.update();
          const worker=waitingServiceWorker || registration?.waiting;
          if(worker){
            refreshingForUpdate=true;
            worker.postMessage({type:"SKIP_WAITING"});
            setTimeout(()=>{
              if(refreshingForUpdate) location.reload();
            },3000);
            return;
          }
          location.reload();
        }catch(err){
          console.warn("Update refresh failed",err);
          location.reload();
        }
      });
    }

    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if(!refreshingForUpdate) return;
      refreshingForUpdate=false;
      location.reload();
    });
  }

  let deferredPrompt;
  const installBtn=document.getElementById("installBtn");
  const installHelp=document.getElementById("installHelp");
  const isStandalone=(typeof window.matchMedia==='function'&&window.matchMedia("(display-mode: standalone)").matches)||window.navigator.standalone===true;
  const isIOS=/iPad|iPhone|iPod/.test(navigator.userAgent)||(
    navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1
  );

  if(installHelp&&isIOS&&!isStandalone){
    installHelp.hidden=false;
    if(installBtn) installBtn.textContent='How to Install';
  }

  if(installBtn&&isStandalone){
    installBtn.style.display="none";
  }else if(installBtn){
    installBtn.style.display="inline-flex";
  }

  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = e;
    if(installBtn&&!isStandalone) installBtn.style.display = "inline-flex";
  });

  if(installBtn){
    installBtn.addEventListener("click", () => {
      if (deferredPrompt) {
        deferredPrompt.prompt();
        deferredPrompt.userChoice.then(() => {
          deferredPrompt = null;
          installBtn.style.display="none";
        });
      }else if(isStandalone){
        toast("App already installed");
      }else if(isIOS){
        if(installHelp) installHelp.hidden=false;
        toast("Tap Share, then Add to Home Screen");
      }else{
        toast("Install prompt is not available on this device yet");
      }
    });
  }

  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    if(installBtn) installBtn.style.display = "none";
    toast("MoneyNest installed");
  });

  window.addEventListener("online", () => {
    setDot("on");
    toast("Back online");
  });

  window.addEventListener("offline", () => {
    setDot("off");
    toast("You are offline");
  });

  setDot(navigator.onLine===false?"off":"on");
})();
