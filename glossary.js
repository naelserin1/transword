// TransWord · glosario de hacking. Son palabras que en ciberseguridad se dicen
// en inglés: traducirlas literal ("carga útil") confunde más de lo que ayuda.
// t = cómo se escribe, k = otras formas, d = qué significa.
// amb = sus formas de una sola palabra también son palabras de todos los días
// ("root" es raíz, "shell" es cáscara): ahí el panel avisa que es un "posible"
// término y no esconde los significados de diccionario.

(() => {
  if (globalThis.TW_FIND_TERM) return;

  const LIST = [
    // Reconocimiento
    { t: "enumeration", amb: true, k: ["enumerate", "enumerating", "enumerated", "enum"], d: "Juntar toda la información posible del objetivo: puertos, servicios, versiones, usuarios. Es el paso que más tiempo lleva y el que más importa." },
    { t: "reconnaissance", amb: true, k: ["recon"], d: "Investigar el objetivo antes de atacar, con información pública o escaneando." },
    { t: "footprinting", d: "Armar el mapa del objetivo: dominios, IPs, tecnologías y servicios expuestos." },
    { t: "fingerprinting", amb: true, k: ["fingerprint"], d: "Identificar qué programa y qué versión corre un servicio a partir de cómo responde." },
    { t: "OSINT", d: "Inteligencia de fuentes abiertas: información pública como redes sociales, buscadores o registros de dominios." },
    { t: "banner grabbing", amb: true, k: ["banner"], d: "Leer el mensaje que muestra un servicio cuando te conectás. Suele decir el programa y su versión." },
    { t: "port scanning", amb: true, k: ["port scan", "port scans", "scan", "scanning", "scanned"], d: "Probar qué puertos de una máquina están abiertos y qué servicio responde en cada uno." },
    { t: "attack surface", d: "Todo lo que un atacante puede tocar desde afuera: servicios, formularios, APIs, usuarios." },
    { t: "fuzzing", amb: true, k: ["fuzz", "fuzzer"], d: "Mandar muchísimas entradas distintas (rutas, parámetros, valores) para encontrar cosas ocultas o hacer fallar un programa." },
    { t: "wordlist", k: ["word list", "wordlists"], d: "Lista de palabras (contraseñas, rutas, usuarios) que una herramienta prueba de a una." },
    { t: "brute force", k: ["bruteforce", "brute forcing", "brute forced"], d: "Probar todas las combinaciones posibles, o una lista enorme, hasta acertar." },
    { t: "virtual host", k: ["vhost", "vhosts", "virtual hosts"], d: "Varias webs servidas desde la misma IP. El servidor elige cuál mostrar según el dominio que pedís." },

    // Vulnerabilidades y explotación
    { t: "exploit", amb: true, k: ["exploits", "exploiting", "exploited", "exploitation"], d: "Código o técnica que aprovecha una vulnerabilidad para hacer algo que no deberías poder hacer. Como verbo: aprovechar esa falla." },
    { t: "payload", amb: true, d: "Lo que mandás para que se ejecute en el objetivo una vez que la falla funciona, por ejemplo el código que te abre una shell." },
    { t: "CVE", d: "Código público que identifica una vulnerabilidad conocida, por ejemplo CVE-2021-44228." },
    { t: "proof of concept", k: ["poc"], d: "Exploit mínimo que demuestra que la vulnerabilidad existe." },
    { t: "zero day", k: ["0 day", "0day", "zeroday"], d: "Vulnerabilidad que el fabricante todavía no conoce o no arregló." },
    { t: "remote code execution", k: ["rce"], d: "Poder ejecutar comandos en una máquina ajena a través de la red. Es de lo más grave que se puede encontrar." },
    { t: "buffer overflow", d: "Escribir más datos de los que entran en un espacio de memoria y pisar lo que hay al lado. Puede permitir ejecutar código." },
    { t: "injection", amb: true, k: ["inject", "injecting", "injected"], d: "Meter código propio en un dato que la aplicación después ejecuta (SQL, comandos, JavaScript…)." },
    { t: "SQL injection", k: ["sqli"], d: "Meter SQL en un campo para que la base de datos ejecute consultas que no debería." },
    { t: "command injection", d: "Meter comandos del sistema en un dato que la aplicación le pasa a la terminal." },
    { t: "cross site scripting", k: ["xss"], d: "Inyectar JavaScript en una página para que se ejecute en el navegador de otra persona." },
    { t: "CSRF", k: ["cross site request forgery"], d: "Hacer que el navegador de alguien logueado mande un pedido que esa persona no quiso hacer." },
    { t: "SSRF", k: ["server side request forgery"], d: "Hacer que el servidor haga pedidos a donde vos quieras, por ejemplo a servicios internos." },
    { t: "local file inclusion", k: ["lfi"], d: "Hacer que la web lea y muestre archivos del propio servidor." },
    { t: "remote file inclusion", k: ["rfi"], d: "Hacer que la web cargue y ejecute un archivo desde un servidor tuyo." },
    { t: "path traversal", k: ["directory traversal"], d: "Usar ../ en una ruta para salir de la carpeta permitida y leer otros archivos." },
    { t: "IDOR", d: "Cambiar un número o ID en un pedido y ver datos de otro usuario porque el servidor no revisa permisos." },
    { t: "deserialization", k: ["insecure deserialization"], d: "Cuando una app rearma objetos a partir de datos que manda el usuario. Si no controla, se le puede hacer ejecutar código." },
    { t: "bypass", amb: true, k: ["bypassing", "bypassed"], d: "Saltear un control de seguridad (login, filtro, antivirus) sin romperlo de frente." },
    { t: "misconfiguration", k: ["misconfigured", "misconfigurations"], d: "Algo mal configurado (permisos, contraseñas por defecto, servicios de más) que abre una puerta." },
    { t: "default credentials", k: ["default creds", "default password"], d: "Usuario y contraseña de fábrica que nadie cambió, como admin/admin." },
    { t: "hardcoded", k: ["hard coded"], d: "Escrito directo en el código, por ejemplo una contraseña, en vez de guardado aparte de forma segura." },
    { t: "shellcode", d: "Pedacito de código máquina que se inyecta en un proceso, casi siempre para abrir una shell." },

    // Acceso y shells
    { t: "shell", amb: true, d: "Una terminal para mandar comandos. \"Conseguir una shell\" es poder ejecutar comandos en el objetivo." },
    { t: "reverse shell", d: "El objetivo se conecta a tu máquina y te da una terminal. Sirve cuando un firewall bloquea las conexiones que entran." },
    { t: "bind shell", d: "El objetivo abre un puerto y espera; vos te conectás a ese puerto y obtenés una terminal." },
    { t: "web shell", k: ["webshell"], d: "Archivo que subís a un servidor web y te deja ejecutar comandos desde el navegador." },
    { t: "listener", amb: true, k: ["listeners"], d: "Programa en tu máquina esperando una conexión, por ejemplo nc -lvnp 4444 para recibir una reverse shell." },
    { t: "TTY", k: ["pty", "interactive shell"], d: "Terminal completa e interactiva. Las shells básicas no la tienen, por eso se \"mejoran\" (upgrade) para usar Ctrl+C, su o vim." },
    { t: "spawn", amb: true, k: ["spawning", "spawned", "spawns"], d: "Lanzar un proceso nuevo. \"Spawn a shell\" es abrir una terminal." },
    { t: "foothold", amb: true, d: "El primer acceso a la máquina, normalmente con un usuario sin privilegios. Desde ahí se sigue." },
    { t: "initial access", d: "El primer acceso a la máquina o a la red." },
    { t: "privilege escalation", k: ["privesc", "escalate privileges", "escalating privileges"], d: "Pasar de un usuario con pocos permisos a uno con más, idealmente root o administrador." },
    { t: "root", amb: true, k: ["rooted", "rooting"], d: "El usuario con todos los permisos en Linux. \"Rootear\" una máquina es llegar a ser root." },
    { t: "SUID", k: ["setuid", "suid bit"], d: "Permiso de Linux que hace que un programa corra con los permisos de su dueño (a veces root) sin importar quién lo ejecuta." },
    { t: "sudo", d: "Comando para ejecutar algo como otro usuario, casi siempre root. sudo -l muestra qué podés correr así." },
    { t: "cron job", k: ["cronjob", "cron"], d: "Tarea programada que Linux ejecuta sola cada cierto tiempo." },
    { t: "persistence", amb: true, d: "Dejar una forma de volver a entrar aunque reinicien la máquina o cambien las contraseñas." },
    { t: "lateral movement", d: "Saltar de una máquina comprometida a otras de la misma red." },
    { t: "pivoting", amb: true, k: ["pivot", "pivots"], d: "Usar una máquina que ya controlás como puente para llegar a redes a las que no tenés acceso directo." },
    { t: "tunneling", amb: true, k: ["tunnel", "tunnelling"], d: "Pasar tráfico a través de otra conexión (por ejemplo SSH) para llegar a servicios que no están expuestos." },
    { t: "port forwarding", d: "Redirigir un puerto de una máquina a otra para alcanzar un servicio que solo escucha adentro." },
    { t: "loot", amb: true, k: ["looting"], d: "Lo que juntás en una máquina comprometida: contraseñas, hashes, claves, archivos interesantes." },
    { t: "flag", amb: true, k: ["flags"], d: "En HackTheBox: el texto secreto que prueba que llegaste (user.txt, root.txt). En un comando: una opción como -p o --help." },
    { t: "box", amb: true, k: ["boxes"], d: "En HackTheBox, una máquina para hackear." },
    { t: "backdoor", amb: true, k: ["backdoors"], d: "Puerta trasera: un acceso oculto que alguien deja para volver a entrar." },
    { t: "command and control", k: ["c2", "c&c"], d: "Servidor desde el que un atacante controla las máquinas infectadas." },
    { t: "beacon", amb: true, k: ["beaconing"], d: "Mensaje que un malware manda cada tanto a su servidor de control para pedir órdenes." },
    { t: "stager", amb: true, k: ["staged"], d: "Payload chico que solo descarga y ejecuta otro más grande." },
    { t: "GTFOBins", d: "Lista de programas normales de Linux que se pueden abusar para escalar privilegios o saltear restricciones." },
    { t: "one liner", k: ["oneliner"], d: "Comando completo escrito en una sola línea." },

    // Contraseñas y cifrado
    { t: "hash", amb: true, k: ["hashes", "hashed", "hashing"], d: "Huella de un dato: convierte una contraseña en un texto fijo que no se puede revertir directamente." },
    { t: "cracking", amb: true, k: ["crack", "cracked"], d: "Descubrir la contraseña detrás de un hash probando muchísimas posibles." },
    { t: "salt", amb: true, k: ["salted"], d: "Dato al azar que se suma a la contraseña antes del hash, para que dos contraseñas iguales no den el mismo hash." },
    { t: "plaintext", k: ["cleartext", "plain text", "clear text"], d: "Texto sin cifrar, legible tal cual, como una contraseña guardada sin protección." },
    { t: "encoding", k: ["encode", "encoded"], d: "Cambiar el formato de un dato (como Base64) para transportarlo. No lo protege: cualquiera lo decodifica." },
    { t: "credentials", amb: true, k: ["creds", "credential"], d: "Datos para entrar: usuario y contraseña, claves o tokens." },
    { t: "token", amb: true, k: ["tokens"], d: "Valor que prueba quién sos sin mandar la contraseña de nuevo, por ejemplo después de loguearte." },
    { t: "session hijacking", d: "Robar la sesión de alguien (su cookie o token) para entrar como esa persona sin su contraseña." },
    { t: "password spraying", amb: true, k: ["spraying"], d: "Probar una o pocas contraseñas comunes contra muchos usuarios, para que no se bloqueen las cuentas." },
    { t: "credential stuffing", d: "Probar usuarios y contraseñas filtrados de otros sitios, porque la gente las repite." },
    { t: "pass the hash", d: "Entrar en Windows usando directamente el hash de la contraseña, sin saber la contraseña." },
    { t: "Kerberoasting", d: "Pedir tickets de servicios en Active Directory y crackearlos en tu máquina para sacar contraseñas." },
    { t: "Active Directory", d: "Sistema de Microsoft que maneja usuarios, equipos y permisos en las redes de empresas." },
    { t: "domain controller", k: ["domain controllers"], d: "Servidor que maneja Active Directory. Quien lo controla, controla toda la red Windows." },

    // Web y red
    { t: "endpoint", k: ["endpoints"], d: "Dirección concreta de una web o API que responde pedidos, como /api/login." },
    { t: "proxy", amb: true, k: ["proxies"], d: "Intermediario entre vos y el servidor. Burp Suite funciona como proxy para ver y cambiar los pedidos." },
    { t: "header", amb: true, k: ["headers"], d: "Datos extra que viajan en cada pedido o respuesta HTTP: cookies, tipo de contenido, navegador." },
    { t: "WAF", k: ["web application firewall"], d: "Firewall para webs: frena pedidos que parecen ataques antes de que lleguen a la aplicación." },
    { t: "IDS", amb: true, k: ["intrusion detection system", "intrusion prevention system"], d: "Sistemas que detectan (IDS) o bloquean (IPS) actividad sospechosa en la red." },
    { t: "sandbox", amb: true, k: ["sandboxed", "sandboxing"], d: "Entorno aislado donde algo corre sin poder afectar al resto del sistema." },
    { t: "evasion", amb: true, k: ["evade", "evading"], d: "Técnicas para que un antivirus o sistema de detección no te vea." },
    { t: "man in the middle", k: ["mitm"], d: "Ponerse en medio de una comunicación para leer o cambiar lo que pasa entre dos partes." },
    { t: "sniffing", amb: true, k: ["sniff", "sniffer"], d: "Capturar y leer el tráfico que pasa por la red." },
    { t: "spoofing", amb: true, k: ["spoof", "spoofed"], d: "Hacerse pasar por otro falsificando una IP, un email o una dirección MAC." },
    { t: "phishing", d: "Engañar a alguien con un mensaje falso para que entregue datos o ejecute algo." },
    { t: "social engineering", d: "Manipular personas, no máquinas, para conseguir acceso o información." },
    { t: "denial of service", k: ["ddos"], d: "Dejar un servicio sin funcionar saturándolo." },

    // Profesión y malware
    { t: "penetration testing", k: ["pentest", "pentesting", "pentester", "penetration test", "penetration tester"], d: "Atacar un sistema con permiso para encontrar fallas antes que un atacante real." },
    { t: "red team", k: ["red teaming", "red teamer"], d: "El equipo que ataca, simulando a atacantes reales." },
    { t: "blue team", k: ["blue teamer"], d: "El equipo que defiende y detecta ataques." },
    { t: "threat actor", k: ["threat actors"], d: "Quien está detrás de un ataque: una persona, un grupo o un país." },
    { t: "engagement", amb: true, d: "Un trabajo de pentest concreto, con alcance, fechas y reglas acordadas con el cliente." },
    { t: "scope", amb: true, k: ["in scope", "out of scope"], d: "Alcance: qué sistemas tenés permiso de atacar en un pentest y cuáles no." },
    { t: "ransomware", d: "Malware que cifra los archivos y pide plata para devolverlos." },
    { t: "rootkit", k: ["rootkits"], d: "Malware que se esconde en lo más profundo del sistema para que no lo detecten." },
    { t: "obfuscation", k: ["obfuscate", "obfuscated"], d: "Hacer código difícil de leer a propósito, para esconder lo que hace." },
    { t: "reverse engineering", amb: true, k: ["reversing"], d: "Desarmar un programa ya compilado para entender cómo funciona." },
    { t: "binary", amb: true, k: ["binaries"], d: "Programa ya compilado, listo para ejecutar." },
  ];

  const norm = (s) =>
    s
      .toLowerCase()
      .replace(/[’']/g, "")
      .replace(/[-_/]+/g, " ")
      .replace(/[^\p{L}\p{N}& ]+/gu, " ")
      .replace(/\s+/g, " ")
      .trim();

  const index = new Map();
  for (const entry of LIST) {
    for (const key of [entry.t, ...(entry.k || [])]) index.set(norm(key), entry);
  }

  // Plurales y verbos conjugados que no están en la lista: "payloads", "exploiting".
  const ENDINGS = [["ies", "y"], ["es", ""], ["s", ""], ["ing", ""], ["ing", "e"], ["ed", ""], ["ed", "e"]];

  // La entrada del glosario para ese texto exacto, o null.
  function entryFor(text) {
    const key = norm(text);
    if (!key) return null;
    let hit = index.get(key);
    for (const [end, add] of hit ? [] : ENDINGS) {
      if (key.length > end.length + 2 && key.endsWith(end)) {
        hit = index.get(key.slice(0, -end.length) + add);
        if (hit) break;
      }
    }
    // Una frase de varias palabras ("port scan", "in scope") ya no es ambigua.
    return hit ? { t: hit.t, d: hit.d, amb: !!hit.amb && !key.includes(" ") } : null;
  }

  // ¿Lo seleccionado es (o es parte de) un término de hacking?
  // Mira hasta 2 palabras antes y después: "shell" en "reverse shell".
  // context = { before, after } con la oración alrededor, o null.
  globalThis.TW_FIND_TERM = (text, context) => {
    const words = (s) => String(s || "").split(/\s+/).filter(Boolean);
    const sel = words(text);
    if (!sel.length || sel.length > 4) return null;
    const pre = context ? words(context.before).slice(-2) : [];
    const post = context ? words(context.after).slice(0, 2) : [];

    let best = null;
    for (let i = 0; i <= pre.length; i++) {
      for (let j = 0; j <= post.length; j++) {
        const phrase = [...pre.slice(pre.length - i), ...sel, ...post.slice(0, j)];
        if (best && phrase.length <= best.size) continue;
        const entry = entryFor(phrase.join(" "));
        if (entry) best = { entry, size: phrase.length };
      }
    }
    return best && best.entry;
  };
})();
