import { useState } from "react";
import { Pressable, ScrollView, Switch, TextInput } from "react-native";
import { Box, HStack, Text, VStack } from "@gluestack-ui/themed";
import { ScreenHeader } from "@components/ScreenHeader";
import { useNavigation } from "@react-navigation/native";
import { AppNavigatorRoutesProps } from "@routes/app.routes";
import { Button } from "@components/Button";


import appSettings from "../../appsettings.json";

type ConfigFieldProps = {
    label: string;
    value: string;
    onChangeText: (value: string) => void;
};

function ConfigField({ label, value, onChangeText }: ConfigFieldProps) {
    return (
        <HStack alignItems="center" justifyContent="space-between" mb="$3">
            <Text color="$gray500" fontSize="$sm" w="$40">
                {label}
            </Text>

            <TextInput
                value={value}
                onChangeText={onChangeText}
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
    onChangeValue: (value: string) => void;
};

function BooleanField({ label, value, onChangeValue }: BooleanFieldProps) {
    return (
        <HStack alignItems="center" justifyContent="space-between" mb="$3">
            <Text color="$gray500" fontSize="$sm">
                {label}
            </Text>

            <Switch
                value={value === "1"}
                onValueChange={(isEnabled) => onChangeValue(isEnabled ? "1" : "0")}
            />
        </HStack>
    );
}

export function Automation() {
    const navigation = useNavigation<AppNavigatorRoutesProps>();

    const [settings, setSettings] = useState({
        ...appSettings,
        MaxDelaySeconds: String(appSettings.MaxDelaySeconds),
        ConnectionStrings: {
            ...appSettings.ConnectionStrings,
        },
        ConfiguraSerial: {
            ...appSettings.ConfiguraSerial,
        },
    });

    const [selectedTransactions, setSelectedTransactions] = useState(
        appSettings.TransacoesHabilitadas.split(";")
    );

    function handleOpenAudit() {
        navigation.navigate("audit");
    }

    function updateField(field: keyof typeof settings, value: string) {
        setSettings((previousSettings) => ({
            ...previousSettings,
            [field]: value,
        }));
    }

    function updateConnectionString(field: keyof typeof settings.ConnectionStrings, value: string) {
        setSettings((previousSettings) => ({
            ...previousSettings,
            ConnectionStrings: {
                ...previousSettings.ConnectionStrings,
                [field]: value,
            },
        }));
    }

    function updateSerialConfig(field: keyof typeof settings.ConfiguraSerial, value: string) {
        setSettings((previousSettings) => ({
            ...previousSettings,
            ConfiguraSerial: {
                ...previousSettings.ConfiguraSerial,
                [field]: value,
            },
        }));
    }

    function toggleTransaction(transaction: string) {
        setSelectedTransactions((previousTransactions) => {
            if (previousTransactions.includes(transaction)) {
                return previousTransactions.filter((item) => item !== transaction);
            }

            return [...previousTransactions, transaction];
        });
    }

    const transactions = appSettings.TransacoesHabilitadas.split(";");

    return (
        <VStack flex={1} bg="$green100">
            <ScreenHeader title="Configuração" />

            <ScrollView contentContainerStyle={{ padding: 24, paddingBottom: 48 }}>
                <Button
                    title="Abrir Auditoria"
                    onPress={handleOpenAudit}
                />

                <Box h={1} bg="$gray400" my="$5" />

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
                        value={settings.ConnectionStrings.Storage}
                        onChangeText={(value) => updateConnectionString("Storage", value)}
                    />
                </Box>

                <ConfigField label="Ambiente" value={settings.Ambiente} onChangeText={(value) => updateField("Ambiente", value)} />
                <ConfigField label="IpSiTef" value={settings.IpSiTef} onChangeText={(value) => updateField("IpSiTef", value)} />
                <ConfigField label="UrlAPI" value={settings.UrlAPI} onChangeText={(value) => updateField("UrlAPI", value)} />
                <ConfigField label="PortaPinPad" value={settings.PortaPinPad} onChangeText={(value) => updateField("PortaPinPad", value)} />
                <ConfigField label="Tempo Mensagem" value={settings.TempoMensagemPinPad} onChangeText={(value) => updateField("TempoMensagemPinPad", value)} />
                <ConfigField label="Reset falha MDB" value={settings.ResetFalhaMDB} onChangeText={(value) => updateField("ResetFalhaMDB", value)} />

                <Box h={1} bg="$gray400" my="$5" />

                <Text color="$gray500" fontSize="$md" fontFamily="$heading" mb="$4">
                    Transações Habilitadas
                </Text>

                <HStack flexWrap="wrap" mb="$5">
                    {transactions.map((transaction) => (
                        <Pressable
                            key={transaction}
                            onPress={() => toggleTransaction(transaction)}
                            style={{ width: "33.33%", marginBottom: 12 }}
                        >
                            <HStack alignItems="center">
                                <Box
                                    w={24}
                                    h={24}
                                    borderWidth={1}
                                    borderColor="$gray500"
                                    borderRadius="$xs"
                                    bg={selectedTransactions.includes(transaction) ? "$green400" : "$gray200"}
                                    mr="$2"
                                />

                                <Text color="$gray500">
                                    {transaction}
                                </Text>
                            </HStack>
                        </Pressable>
                    ))}
                </HStack>

                <Box h={1} bg="$gray400" my="$5" />

                <Text color="$gray500" fontSize="$md" fontFamily="$heading" mb="$4">
                    Configuração Serial
                </Text>

                <ConfigField label="Porta" value={settings.ConfiguraSerial.Porta} onChangeText={(value) => updateSerialConfig("Porta", value)} />
                <ConfigField label="BaudRate" value={settings.ConfiguraSerial.BaudRate} onChangeText={(value) => updateSerialConfig("BaudRate", value)} />
                <ConfigField label="Timeout Produto" value={settings.ConfiguraSerial.TimeoutSelecionarProduto} onChangeText={(value) => updateSerialConfig("TimeoutSelecionarProduto", value)} />
                <ConfigField label="Timeout Leitura" value={settings.ConfiguraSerial.TimeoutEsperaLeitura} onChangeText={(value) => updateSerialConfig("TimeoutEsperaLeitura", value)} />
                <ConfigField label="Crédito MDB" value={settings.ConfiguraSerial.CreditoMDB} onChangeText={(value) => updateSerialConfig("CreditoMDB", value)} />
                <ConfigField label="Crédito em reais" value={settings.ConfiguraSerial.CreditoEmReais} onChangeText={(value) => updateSerialConfig("CreditoEmReais", value)} />

                <Box h={1} bg="$gray400" my="$5" />

                <BooleanField label="Habilitar EVA" value={settings.HabilitarEVA} onChangeValue={(value) => updateField("HabilitarEVA", value)} />
                <BooleanField label="Habilitar TEF" value={settings.HabilitarTEF} onChangeValue={(value) => updateField("HabilitarTEF", value)} />
                <BooleanField label="Habilitar PIX" value={settings.HabilitarPIX} onChangeValue={(value) => updateField("HabilitarPIX", value)} />
                <BooleanField label="Habilitar RFID" value={settings.HabilitarRfid} onChangeValue={(value) => updateField("HabilitarRfid", value)} />
                <BooleanField label="Consumo Livre" value={settings.HabilitarConsumoLivre} onChangeValue={(value) => updateField("HabilitarConsumoLivre", value)} />

                <ConfigField label="Tipo Máquina" value={settings.TipoMaquina} onChangeText={(value) => updateField("TipoMaquina", value)} />
                <ConfigField label="Modo operação" value={settings.ModoOperacao} onChangeText={(value) => updateField("ModoOperacao", value)} />
                <BooleanField label="PL usa valor API" value={settings.PLUsaValorAPI} onChangeValue={(value) => updateField("PLUsaValorAPI", value)} />
                <BooleanField label="Health Check" value={settings.HabilitarHealthCheck} onChangeValue={(value) => updateField("HabilitarHealthCheck", value)} />
                <ConfigField label="MaxDelaySeconds" value={settings.MaxDelaySeconds} onChangeText={(value) => updateField("MaxDelaySeconds", value)} />
            </ScrollView>
        </VStack>
    );
}
