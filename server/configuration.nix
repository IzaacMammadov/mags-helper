# Everything about the server but the site itself, which is in /srv/magshelper: put there each
# night from GitHub, or at once by deploy.sh.
{ self, lib, pkgs, ... }:

let
  site = "/srv/magshelper";
  # The one script written into index.html itself, which sets the theme before the page is drawn.
  theme = "pxBmP8wpTP7sOHw3YbE/V5Mh2SlnJUIMM0kdZBfBkZY=";

  python = pkgs.python3.withPackages (ps: with ps; [ fastapi rapidfuzz beautifulsoup4 ]);

  # What the jobs hold between nights, and where the server notes how its own jobs ended.
  held = "${site}/held";
  notes = "/var/lib/magshelper-notes";
  data = {
    MAGSHELPER_HELD = held;
    MAGSHELPER_DATA = "${site}/live/frontend/public/data";
    PYTHONDONTWRITEBYTECODE = "1";
  };

  script = name: env: pkgs.writeShellApplication {
    name = "magshelper-${name}";
    runtimeInputs = with pkgs; [ bash coreutils git jq nodejs python3 systemd util-linux ];
    runtimeEnv = env;
    text = builtins.readFile (./. + "/${name}.sh");
  };
  # Run at the end of a job, however it went, for the morning's email.
  note = job: "+${lib.getExe (script "note" { NOTES = notes; })} ${job}";
  publish = work: script "publish" { WORK = work; SITE = site; OWNER = "magshelper"; TAKE = "${./take_data.py}"; };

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
  systemd.services.magshelper-site = {
    description = "Publish the site as it is on GitHub";
    wants = [ "network-online.target" ];
    after = [ "network-online.target" ];
    environment = {
      REPO = "https://github.com/IzaacMammadov/mags-helper.git";
      WORK = "/var/lib/magshelper-site";
      HOME = "/var/lib/magshelper-site";
      SITE = site;
      THEME = theme;
    };
    serviceConfig = {
      Type = "oneshot";
      User = "magshelper-site";
      StateDirectory = "magshelper-site";
      ExecStart = lib.getExe (script "build" { });
      ExecStartPost = "+${lib.getExe (publish "/var/lib/magshelper-site")}";
      ExecStopPost = note "site";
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

  # ---- What the site looks up and rests on, brought up to date each night ----
  users.users.magshelper = { isSystemUser = true; group = "magshelper"; };
  users.groups.magshelper = { };
  systemd.tmpfiles.rules = [
    "d ${site} 0755 root root -"
    "d ${site}/live 0755 magshelper magshelper -"
    "d ${held} 0755 magshelper magshelper -"
    "d ${notes} 0755 root root -"
    "d /etc/magshelper 0755 root root -"
  ];
  systemd.services.magshelper-data = {
    description = "Bring everything the site looks up and rests on up to date";
    wants = [ "network-online.target" ];
    after = [ "network-online.target" "magshelper-site.service" ];
    environment = data;
    # Nothing to do until the site has been put here.
    unitConfig.ConditionPathExists = "${site}/live/backend/nightly.py";
    serviceConfig = {
      Type = "oneshot";
      User = "magshelper";
      ExecStart = "${python}/bin/python3 ${site}/live/backend/nightly.py";
      # Once a month it goes through every postcode, which is slow here.
      TimeoutStartSec = "4h";
      MemoryMax = "1G";
      # It may write to its own files, and nothing else.
      ProtectSystem = "strict";
      ReadWritePaths = [ "${site}/live" held ];
      ProtectHome = true;
      PrivateTmp = true;
      NoNewPrivileges = true;
    };
  };
  systemd.timers.magshelper-data = {
    wantedBy = [ "timers.target" ];
    timerConfig = { OnCalendar = "*-*-* 04:10"; RandomizedDelaySec = "30m"; Persistent = true; };
  };

  # ---- The morning's email ----
  # Whatever happened in the night, and whether or not anything did. Two files say where it goes, and are
  # on the server only: /etc/magshelper/mail-to has the address, and /etc/magshelper/mail-server the mail
  # server of that address, as `<server> smtp --starttls`. Until they are there nothing is sent.
  systemd.services.magshelper-email = {
    description = "Email what the night's jobs did";
    # Where they are still going, it waits for them.
    after = [ "nullmailer.service" "nixos-upgrade.service" "magshelper-site.service" "magshelper-data.service" ];
    unitConfig.ConditionPathExists = [ "/etc/magshelper/mail-to" "${site}/live/backend/daily_email.py" ];
    path = [ "/run/wrappers" pkgs.systemd ];
    environment = data // { MAGSHELPER_NOTES = notes; MAGSHELPER_SITE = site; MAGSHELPER_MAIL_TO = "%d/to"; };
    serviceConfig = {
      Type = "oneshot";
      User = "magshelper";
      LoadCredential = "to:/etc/magshelper/mail-to";
      ExecStart = "${python}/bin/python3 ${site}/live/backend/daily_email.py";
      ProtectHome = true;
      PrivateTmp = true;
    };
  };
  systemd.timers.magshelper-email = {
    wantedBy = [ "timers.target" ];
    timerConfig = { OnCalendar = "*-*-* 06:30"; Persistent = true; };
  };
  # Holds each email until the mail server it is for has taken it, trying again for as long as that is.
  services.nullmailer = {
    enable = true;
    remotesFile = "/etc/magshelper/mail-server";
    config = {
      me = "magshelper.co.uk";
      allmailfrom = "site@magshelper.co.uk";
      maxpause = 3600;
      sendtimeout = 300;
    };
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
  systemd.services.nixos-upgrade.serviceConfig.ExecStopPost = note "upgrade";
  nix = {
    settings.experimental-features = [ "nix-command" "flakes" ];
    gc = { automatic = true; dates = "weekly"; options = "--delete-older-than 14d"; };
  };
  services.journald.settings.Journal.SystemMaxUse = "200M";
  zramSwap.enable = true;
  time.timeZone = "Europe/London";

  boot.initrd.availableKernelModules = [ "virtio_pci" "virtio_blk" "virtio_scsi" "virtio_net" "ata_piix" "sd_mod" ];
  boot.loader.grub.enable = true;
  # With magshelper-publish, which deploy.sh runs on what it has sent.
  environment.systemPackages = [ pkgs.htop pkgs.rsync (publish site) ];
  system.stateVersion = "26.11";
}
