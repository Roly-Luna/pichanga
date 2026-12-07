# PICHANGA

Aplicación web mobile-first para organizar un torneo de fútbol 7 con cuatro equipos, seis partidos de liga y una gran final.

## Funciones
- Vista pública sin iniciar sesión: equipos y escudos, calendario de siete partidos, resultados y tabla de clasificación.
- Panel privado para actualizar los cuatro equipos, subir sus escudos y registrar los resultados.
- Los dos primeros de la fase de liga clasifican a la final.
- Cada partido contempla 14 minutos de juego y 3 minutos de rehidratación (17 minutos por partido).
- Actualización en vivo entre dispositivos mediante Supabase Realtime.
- No se registran jugadores ni goleadores.

## Calendario
La fase de liga tiene seis partidos, todos contra todos:
1. Equipo A vs. Equipo B
2. Equipo C vs. Equipo D
3. Equipo A vs. Equipo C
4. Equipo B vs. Equipo D
5. Equipo A vs. Equipo D
6. Equipo B vs. Equipo C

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
