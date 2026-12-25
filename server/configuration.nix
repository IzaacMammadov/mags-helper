# Everything about the server but the site itself, which is in /srv/magshelper: put there each
# night from GitHub, or at once by deploy.sh.
{ self, lib, pkgs, ... }:

let
  site = "/srv/magshelper";
  # The one script written into index.html itself, which sets the theme before the page is drawn.
  theme = "pxBmP8wpTP7sOHw3YbE/V5Mh2SlnJUIMM0kdZBfBkZY=";

  python = pkgs.python3.withPackages (ps: with ps; [ fastapi rapidfuzz beautifulsoup4 ]);

  # A page may ask for nothing but this site's own files, and send nothing anywhere: the browser
  # itself holds it to that. The script named by its hash is the one in index.html.
  policy = lib.concatStringsSep "; " [
    "default-src 'none'"
    "script-src 'self' 'sha256-${theme}'"
    "style-src 'self' 'unsafe-inline'"
    "img-src 'self' data:"
    "font-src 'self' data:"
    "connect-src 'self'"
    "form-action 'none'"
    "base-uri 'none'"
    "frame-ancestors 'none'"
  ];
in
{
  networking.hostName = "magshelper";

  # ---- Where it is ----
  # As Mythic Beasts set it up: fixed addresses, and a way out by each.
  networking.useDHCP = false;
  systemd.network = {
    enable = true;
    networks."10-uplink" = {
      matchConfig.PermanentMACAddress = "52:54:00:cd:0d:e5";
      address = [ "93.93.129.92/24" "2a00:1098:774::1/128" ];
      routes = [
        { Gateway = "93.93.129.1"; }
        { Gateway = "fe80::1"; GatewayOnLink = true; }
      ];
      dns = [ "2a00:1098:0:80:1000::12" "2a00:1098:0:82:1000::10" "9.9.9.9" ];
      linkConfig.RequiredForOnline = "routable";
    };
  };

  # ---- Who can get in: with this key, and no password ----
  users.users.root.openssh.authorizedKeys.keys = [
    "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIKVsxho8C6FCxYJ+8kV2bLONQAA7zdpTIjSSjaz4jDTu izaac@ThinkPad"
  ];
  services.openssh = {
    enable = true;
    settings = {
      PasswordAuthentication = false;
      KbdInteractiveAuthentication = false;
      PermitRootLogin = "prohibit-password";
    };
  };
  networking.firewall = {
    allowedTCPPorts = [ 80 443 ]; # and 22, which openssh opens
    allowedUDPPorts = [ 443 ];
  };

  # ---- The site ----
  # Caddy gets the HTTPS certificates, and renews them, by itself. No visit is written down.
  services.caddy = {
    enable = true;
    virtualHosts."magshelper.co.uk" = {
      logFormat = "output discard";
      extraConfig = ''
        encode zstd gzip
        header {
          Content-Security-Policy "${policy}"
          Strict-Transport-Security "max-age=31536000"
          X-Content-Type-Options nosniff
          Referrer-Policy no-referrer
          Permissions-Policy "camera=(), microphone=(), geolocation=()"
          -Server
        }
        # Named by what is in them, so one never changes. All else is asked about each time.
        header /assets/* Cache-Control "public, max-age=31536000, immutable"
        @asked not path /assets/*
        header @asked Cache-Control no-cache
        handle /data/* {
          root * ${site}/live/frontend/public
          file_server
        }
        handle {
          root * ${site}/site
          file_server
        }
      '';
    };
    virtualHosts."www.magshelper.co.uk" = {
      serverAliases = [ "magshelper.com" "www.magshelper.com" ];
      logFormat = "output discard";
      extraConfig = "redir https://magshelper.co.uk{uri} permanent";
    };
  };

  # ---- What is on GitHub, published each night ----
  # Built by a user who can write to its own folder and nowhere else, and only what builds is
  # published. deploy.sh does not wait for this.
  systemd.services.magshelper-site = let
    script = name: pkgs.writeShellApplication {
      inherit name;
      runtimeInputs = with pkgs; [ bash git nodejs python3 diffutils ];
      text = builtins.readFile (./. + "/${name}.sh");
    };
  in {
    description = "Publish the site as it is on GitHub";
    wants = [ "network-online.target" ];
    after = [ "network-online.target" ];
    environment = {
      REPO = "https://github.com/IzaacMammadov/mags-helper.git";
      WORK = "/var/lib/magshelper-site";
      HOME = "/var/lib/magshelper-site";
      SITE = site;
      THEME = theme;
      OWNER = "magshelper:magshelper";
    };
    serviceConfig = {
      Type = "oneshot";
      User = "magshelper-site";
      StateDirectory = "magshelper-site";
      ExecStart = lib.getExe (script "build");
      ExecStartPost = "+${lib.getExe (script "publish")}";
      ProtectSystem = "strict";
      ProtectHome = true;
      PrivateTmp = true;
      NoNewPrivileges = true;
      MemoryMax = "1500M";
      TimeoutStartSec = "20min";
    };
  };
  systemd.timers.magshelper-site = {
    wantedBy = [ "timers.target" ];
    timerConfig = { OnCalendar = "*-*-* 03:45"; Persistent = true; };
  };
  users.users.magshelper-site = { isSystemUser = true; group = "magshelper-site"; };
  users.groups.magshelper-site = { };

  # ---- The offences and guidelines, looked for afresh each night ----
  users.users.magshelper = { isSystemUser = true; group = "magshelper"; };
  users.groups.magshelper = { };
  systemd.tmpfiles.rules = [ "d ${site} 0755 root root -" "d ${site}/live 0755 magshelper magshelper -" ];
  systemd.services.magshelper-data = {
    description = "Bring the offences and guidelines up to date";
    wants = [ "network-online.target" ];
    after = [ "network-online.target" ];
    # Nothing to do until the site has been put here.
    unitConfig.ConditionPathExists = "${site}/live/backend/build_data.py";
    serviceConfig = {
      Type = "oneshot";
      User = "magshelper";
      ExecStart = "${python}/bin/python3 ${site}/live/backend/build_data.py";
      # It may write to its own files, and nothing else.
      ProtectSystem = "strict";
      ReadWritePaths = [ "${site}/live" ];
      ProtectHome = true;
      PrivateTmp = true;
      NoNewPrivileges = true;
    };
  };
  systemd.timers.magshelper-data = {
    wantedBy = [ "timers.target" ];
    timerConfig = { OnCalendar = "*-*-* 04:10"; RandomizedDelaySec = "30m"; Persistent = true; };
  };

  # ---- Looking after itself ----
  # The same setup on the latest NixOS 26.11, each night, starting again where that is needed.
  system.autoUpgrade = {
    enable = true;
    flake = self.outPath;
    flags = [ "--update-input" "nixpkgs" "--no-write-lock-file" ];
    dates = "03:10";
    allowReboot = true;
  };
  nix = {
    settings.experimental-features = [ "nix-command" "flakes" ];
    gc = { automatic = true; dates = "weekly"; options = "--delete-older-than 14d"; };
  };
  services.journald.settings.Journal.SystemMaxUse = "200M";
  zramSwap.enable = true;
  time.timeZone = "Europe/London";

  boot.initrd.availableKernelModules = [ "virtio_pci" "virtio_blk" "virtio_scsi" "virtio_net" "ata_piix" "sd_mod" ];
  boot.loader.grub.enable = true;
  environment.systemPackages = [ pkgs.htop pkgs.rsync ];
  system.stateVersion = "26.11";
}
