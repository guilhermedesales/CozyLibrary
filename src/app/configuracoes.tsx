import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { NavbarPilula } from '@/components/navegacao/NavbarPilula';

export default function TelaConfiguracoes() {
  return (
    <View style={styles.container}>
      <Text style={styles.texto}>Tela de Configurações</Text>
      <NavbarPilula />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#1a1310',
    alignItems: 'center',
    justifyContent: 'center',
  },
  texto: {
    color: '#EFE6D8',
    fontSize: 16,
    fontWeight: '600',
  },
});