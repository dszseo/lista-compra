import { useState } from "preact/hooks";
import { Añadir } from "../components/Añadir";
import { Vacio, cuanto, fechaCorta } from "../components/comunes";
import {
  aplica,
  añadir,
  gastaUna,
  info,
  loTengo,
  quedaPoco,
  quitarDespensa,
  seAcabo,
} from "../lib/acciones";
import { quedaPoco as esPoco, textoQuedan } from "../lib/logica";
import { datos } from "../lib/store";
import { encaja, palabras } from "../lib/texto";
import { ordenZonas } from "./Lista";
import { navigate } from "../router";

export function Despensa() {
  const d = datos.value;
  const [q, setQ] = useState("");
  const b = palabras(q);
  const todo = Object.entries(d.despensa).filter(
    ([, x]) => !b.length || encaja(b, palabras(x.nombre)),
  );
  const tengo = todo.filter(([, x]) => x.estado === "tengo");
  const acabado = todo
    .filter(([, x]) => x.estado === "agotado")
    .sort((a, z) => z[1].fecha - a[1].fecha);
  const zonas = ordenZonas();

  const meter = (id: string, texto?: string) => {
    if (texto && !d.despensa[id]) {
      const nombre = texto.charAt(0).toUpperCase() + texto.slice(1);
      aplica(
        [
          {
            col: "despensa",
            id,
            data: {
              nombre,
              zona: "Otros",
              estado: "tengo",
              unidades: null,
              fecha: Date.now(),
            },
          },
        ],
        `En casa: ${nombre}`,
      );
    } else loTengo(id);
  };

  return (
    <div class="pantalla">
      <div class="fijo">
        <Añadir
          onQ={setQ}
          alAñadir={meter}
          placeholder="Buscar o apuntar lo que tienes…"
        />
      </div>
      <p class="nota-gris">
        Se llena sola con los tickets y con «Terminar compra», y se descuenta al
        marcar una receta como hecha. Lo que gastes por tu cuenta, con «−1».
        Cuando queda un tercio (de 6 latas, 2) lo paso a la lista. Nunca será
        exacta: corrígela cuando veas algo mal.
      </p>

      {!Object.keys(d.despensa).length && (
        <Vacio>
          Aún no hay nada. Reenvíame el ticket de la compra o apunta arriba lo
          que tienes.
        </Vacio>
      )}

      {zonas.map((z) => {
        const xs = tengo
          .filter(([, x]) => (zonas.includes(x.zona) ? x.zona : "Otros") === z)
          .sort((a, c) => a[1].nombre.localeCompare(c[1].nombre, "es"));
        if (!xs.length) return null;
        return (
          <section key={z} class="zona">
            <h2>{z}</h2>
            <ul class="items">
              {xs.map(([id, x]) => (
                <li key={id} class="item con-botones">
                  <button
                    class="item-texto"
                    onClick={() =>
                      navigate("/producto/" + encodeURIComponent(id))
                    }
                  >
                    <span class="item-nombre">{x.nombre}</span>
                    <span class="item-nota">
                      {[
                        textoQuedan(id, x.unidades, info) || cuanto(x.unidades),
                        x.larga || info(id).larga ? "dura meses" : "",
                        d.lista[id] && !d.lista[id].cogido ? "en la lista" : "",
                        `desde el ${fechaCorta(x.fecha)}`,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </button>
                  <span class="botones-item">
                    {x.unidades != null && (
                      <button
                        class="mini"
                        aria-label={`He gastado una: ${x.nombre}`}
                        onClick={() => gastaUna(id)}
                      >
                        −1
                      </button>
                    )}
                    {!(d.lista[id] && !d.lista[id].cogido) && (
                      <button
                        class={
                          "mini" +
                          (esPoco(id, x.unidades, d, info) ? " fuerte" : "")
                        }
                        onClick={() => quedaPoco(id)}
                      >
                        Queda poco
                      </button>
                    )}
                    <button class="mini" onClick={() => seAcabo(id)}>
                      Se acabó
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        );
      })}

      {acabado.length > 0 && (
        <section class="zona">
          <h2>Se ha acabado ({acabado.length})</h2>
          <ul class="items">
            {acabado.map(([id, x]) => {
              const en = d.lista[id] && !d.lista[id].cogido;
              return (
                <li key={id} class="item apagado">
                  <button
                    class="item-texto"
                    onClick={() =>
                      navigate("/producto/" + encodeURIComponent(id))
                    }
                  >
                    <span class="item-nombre">{x.nombre}</span>
                    <span class="item-nota">
                      {en ? "en la lista" : `el ${fechaCorta(x.fecha)}`}
                    </span>
                  </button>
                  {!en && (
                    <button class="mini" onClick={() => añadir(id, "despensa")}>
                      A la lista
                    </button>
                  )}
                  <button class="mini" onClick={() => loTengo(id)}>
                    Lo tengo
                  </button>
                  <button
                    class="quitar"
                    aria-label={`Quitar ${x.nombre}`}
                    onClick={() => quitarDespensa(id)}
                  >
                    ✕
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
