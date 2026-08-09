import React from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useRouter, usePathname } from 'expo-router';

type AbaNavbar = 'biblioteca' | 'configuracoes' | 'perfil';

const ABAS: { chave: AbaNavbar; rota: string; icone: keyof typeof Feather.glyphMap }[] = [
  { chave: 'configuracoes', rota: '/configuracoes', icone: 'settings' },
  { chave: 'biblioteca', rota: '/', icone: 'home' },
  { chave: 'perfil', rota: '/perfil', icone: 'user' },
];

function abaAtivaPeloCaminho(caminho: string): AbaNavbar {
  if (caminho.startsWith('/configuracoes')) return 'configuracoes';
  if (caminho.startsWith('/perfil')) return 'perfil';
  return 'biblioteca';
}

export function NavbarPilula() {
  const router = useRouter();
  const caminhoAtual = usePathname();
  const abaAtiva = abaAtivaPeloCaminho(caminhoAtual);

  function navegarPara(rota: string) {
    if (abaAtivaPeloCaminho(rota) === abaAtiva) return;
    router.push(rota as any);
  }

  return (
    <View style={styles.container} pointerEvents="box-none">
      <View style={styles.pilula}>
        {ABAS.map((aba) => {
          const ativa = aba.chave === abaAtiva;
          return (
            <Pressable
              key={aba.chave}
              onPress={() => navegarPara(aba.rota)}
              style={[styles.botaoAba, ativa && styles.botaoAbaAtiva]}
              hitSlop={6}
            >
              <Feather
                name={aba.icone}
                size={20}
                color={ativa ? '#1a1310' : 'rgba(239,230,216,0.55)'}
              />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    bottom: 28,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  pilula: {
    flexDirection: 'row',
    gap: 6,
    backgroundColor: 'rgba(18,13,8,0.96)',
    borderRadius: 32,
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  botaoAba: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
  },
  botaoAbaAtiva: {
    backgroundColor: '#EFE6D8',
  },
});