import { useState } from "react";
import { ScrollView, Switch, TextInput } from "react-native";
import { Box, HStack, Text, VStack } from "@gluestack-ui/themed";
import { ScreenHeader } from "@components/ScreenHeader";

import appSettings from "../../appsettings.json";

type ConfigFieldProps = {
    label: string;
    value: string;
};

function ConfigField({ label, value }: ConfigFieldProps) {
    return (
        <HStack alignItems="center" justifyContent="space-between" mb="$3">
            <Text color="$gray500" fontSize="$sm" w="$40">
                {label}
            </Text>

            <TextInput
                value={value}
                editable={false}
                style={{
                    width: 150,
                    height: 36,
                    borderWidth: 1,
                    borderColor: "#E5E7EB",
                    borderRadius: 6,
                    backgroundColor: "#FFFFFF",
                    color: "#29292E",
                    paddingHorizontal: 10,
                }}
            />
        </HStack>
    );
}

type BooleanFieldProps = {
    label: string;
    value: string;
};

function BooleanField({ label, value }: BooleanFieldProps) {
    const [isEnabled, setIsEnabled] = useState(value === "1");

    return (
        <HStack alignItems="center" justifyContent="space-between" mb="$3">
            <Text color="$gray500" fontSize="$sm">
                {label}
            </Text>

            <Switch value={isEnabled} onValueChange={setIsEnabled} />
        </HStack>
    );
}

export function Automation() {
    const enabledTransactions = appSettings.TransacoesHabilitadas.split(";");

    return (
        <VStack flex={1} bg="$green100">
            <ScreenHeader title="Configuração" />

            <ScrollView contentContainerStyle={{ padding: 24, paddingBottom: 48 }}>

                <Box
                    borderWidth={1}
                    borderColor="$gray400"
                    borderRadius="$md"
                    p="$4"
                    mb="$5"
                >

                    <Text color="$gray500" fontSize="$md" fontFamily="$heading" mb="$4">
                        ConnectionStrings
                    </Text>

                    <ConfigField
                        label="Storage"
                        value={appSettings.ConnectionStrings.Storage}
                    />
                </Box>

                <ConfigField label="Ambiente" value={appSettings.Ambiente} />
                <ConfigField label="IpSiTef" value={appSettings.IpSiTef} />
                <ConfigField label="UrAPI" value={appSettings.UrlAPI} />
                <ConfigField label="PortaPinPad" value={appSettings.PortaPinPad} />
                <ConfigField label="Tempo Mensagem" value={appSettings.TempoMensagemPinPad} />
                <ConfigField label="Reset falha MDB" value={appSettings.ResetFalhaMDB} />

                <Box h={1} bg="$gray400" my="$5" />

                <Text color="$gray500" fontSize="$md" fontFamily="$heading" mb="$4">
                    Transações Habilitadas
                </Text>

                <HStack flexWrap="wrap" gap="$3" mb="$5">
                    {enabledTransactions.map((transaction) => (
                        <HStack key={transaction} alignItems="center" mr="$3">
                            <Box
                                w={24}
                                h={24}
                                borderWidth={1}
                                borderColor="$gray500"
                                borderRadius="$xs"
                                bg="$green400"
                                mr="$2"
                            />

                            <Text color="$gray500">
                                {transaction}
                            </Text>
                        </HStack>
                    ))}
                </HStack>

                <Box h={1} bg="$gray400" my="$5" />

                <Text color="$gray500" fontSize="$md" fontFamily="$heading" mb="$4">
                    Configuração Serial
                </Text>

                <ConfigField label="Porta" value={appSettings.ConfiguraSerial.Porta} />
                <ConfigField label="BaudRate" value={appSettings.ConfiguraSerial.BaudRate} />
                <ConfigField label="Timeout Produto" value={appSettings.ConfiguraSerial.TimeoutSelecionarProduto} />
                <ConfigField label="Timeout Leitura" value={appSettings.ConfiguraSerial.TimeoutEsperaLeitura} />
                <ConfigField label="Crédito MDB" value={appSettings.ConfiguraSerial.CreditoMDB} />
                <ConfigField label="Crédito em reais" value={appSettings.ConfiguraSerial.CreditoEmReais} />

                <Box h={1} bg="$gray400" my="$5" />

                <BooleanField label="Habilitar EVA" value={appSettings.HabilitarEVA} />
                <BooleanField label="Habilitar TEF" value={appSettings.HabilitarTEF} />
                <BooleanField label="Habilitar PIX" value={appSettings.HabilitarPIX} />
                <BooleanField label="Habilitar RFID" value={appSettings.HabilitarRfid} />
                <BooleanField label="Consumo Livre" value={appSettings.HabilitarConsumoLivre} />

                <ConfigField label="Tipo Máquina" value={appSettings.TipoMaquina} />
                <ConfigField label="Modo operação" value={appSettings.ModoOperacao} />
                <BooleanField label="PL usa valor API" value={appSettings.PLUsaValorAPI} />
                <BooleanField label="Health Check" value={appSettings.HabilitarHealthCheck} />
                <ConfigField label="MaxDelaySeconds" value={String(appSettings.MaxDelaySeconds)} />
            </ScrollView>
        </VStack>
    );
}
