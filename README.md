# PICHANGA

Aplicación web mobile-first para organizar un torneo de fútbol 7 con cuatro equipos, seis partidos de liga y una gran final.

## Funciones
- Vista pública sin iniciar sesión: equipos y escudos, calendario de siete partidos, resultados y tabla de clasificación.
- Panel privado para actualizar los cuatro equipos, subir sus escudos y registrar los resultados.
- Los dos primeros de la fase de liga clasifican a la final.
- Sábado 12 de diciembre de 2026, de 7:00 PM a 9:00 PM aprox., en Cancha La 10 (https://maps.app.goo.gl/aZEw1sh8FGUuk4PF9).
- Cada partido dura 14 minutos con 2 minutos de descanso entre partidos; tras el partido 6 hay 5 minutos de descanso y la gran final dura 15 minutos.
- Panel «En vivo»: muestra en tiempo real el partido en juego (minuto, tiempo restante y marcador), el descanso y qué equipos juegan después. El marcador se actualiza en vivo si el administrador lo guarda durante el partido.
- Para probar el panel antes del torneo, abre la página con `?hora=19:20` (simula esa hora del día del torneo).
- Actualización en vivo entre dispositivos mediante Supabase Realtime.
- No se registran jugadores ni goleadores.

## Calendario
La fase de liga tiene seis partidos, todos contra todos:
1. 7:00 – 7:14 PM · Equipo A vs. Equipo B
2. 7:16 – 7:30 PM · Equipo C vs. Equipo D
3. 7:32 – 7:46 PM · Equipo A vs. Equipo C
4. 7:48 – 8:02 PM · Equipo B vs. Equipo D
5. 8:04 – 8:18 PM · Equipo A vs. Equipo D
6. 8:20 – 8:34 PM · Equipo B vs. Equipo C

Descanso de 5 minutos y gran final de 8:39 a 8:54 PM.

El séptimo partido es la gran final entre los dos primeros de la tabla. La final no modifica la clasificación de la fase de liga.

## Clasificación
- Victoria: 3 puntos.
- Empate: 1 punto.
- Derrota: 0 puntos.
- Desempate: diferencia de goles y goles a favor.

## Tecnologías
HTML, CSS, JavaScript y Supabase (Database, Auth y Realtime).

## Configuración
1. Crea un proyecto en https://supabase.com/.
2. Ejecuta `supabase/schema.sql` en SQL Editor.
3. En Authentication, crea el usuario administrador configurado en `config.js`.
4. En Database / Replication, habilita Realtime para `public.tournament_state`.
5. Configura en `config.js` el Project URL y la publishable/anon key. No coloques una `service_role` key en el navegador.
6. En Netlify, conecta el repositorio `Roly-Luna/pichanga`. Deja el Build command vacío y utiliza `.` como Publish directory.

## Acceso
El público puede consultar el torneo sin iniciar sesión. La administración requiere la cuenta configurada en Supabase Auth. Las políticas RLS de la tabla controlan los permisos de escritura.

## Publicación en Netlify
- Repositorio: `Roly-Luna/pichanga`
- Build command: vacío
- Publish directory: `.`
- Archivo de entrada: `index.html`
- No requiere proceso de compilación.
